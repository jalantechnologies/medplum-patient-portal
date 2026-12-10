import {
  createReference,
  escapeSearchValue,
  formatSearchQuery,
  getReferenceString,
  isResource,
  type MedplumClient,
  normalizeErrorString,
  Operator,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Bundle,
  Consent,
  Patient,
  Project,
  ProjectMembership,
  ProjectMembershipAccess,
  User,
} from "@medplum/fhirtypes";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  ACCESS_POLICY_PARAMETER,
  CONSENT_CODING,
  CONSENT_STATUS,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  formatSearchToken,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  USER_MULTI_FACTOR_AUTHENTICATION_METHOD,
} from "../src/apps/frontend/constants/fhir.ts";
import {
  assertEveryEntrySucceeded,
  type ExampleBundle,
  findPatient,
  moveDatesToDay,
  type PatientName,
  readContactEmail,
  readPatientEmail,
  readPatientName,
} from "./example-data.ts";

export interface ExampleSettings {
  clientIdentifier: string;
  clientSecret: string;
  patientPassword: string;
  portalProjectIdentifier: string;
  serverAddress: string;
}

export interface LoadExampleDataParameters {
  day: Temporal.PlainDate;
  dependentBundles: ExampleBundle[];
  exampleBundles: ExampleBundle[];
  medplumClient: MedplumClient;
  report: (message: string) => void;
  settings: ExampleSettings;
}

interface ReadSettingsParameters {
  environment: Record<string, string | undefined>;
  mode: string;
}

interface ExamplePatient {
  bundle: Bundle;
  email: string;
  filePath: string;
  name: PatientName;
}

interface ExampleDependent {
  accountPatient: ExamplePatient;
  bundle: Bundle;
  filePath: string;
  name: PatientName;
}

interface PortalAccessPolicies {
  accessPolicy: WithId<AccessPolicy>;
  familyAccessPolicy: WithId<AccessPolicy>;
  limitedFamilyAccessPolicy: WithId<AccessPolicy>;
}

interface PortalProject extends PortalAccessPolicies {
  project: WithId<Project>;
}

interface AccessPolicyFile {
  path: string;
  purpose: string;
}

interface Account {
  membership: WithId<ProjectMembership>;
  message: string;
}

interface PatientAccount {
  membership: WithId<ProjectMembership>;
  patient: WithId<Patient>;
}

interface DependentAccount extends PatientAccount {
  familyAccessPolicy: WithId<AccessPolicy>;
  name: PatientName;
}

interface DependentApprovalParameters {
  accountPatient: WithId<Patient>;
  day: Temporal.PlainDate;
  dependent: WithId<Patient>;
  medplumClient: MedplumClient;
}

interface DependentGrantParameters extends DependentAccount {
  dependent: WithId<Patient>;
  medplumClient: MedplumClient;
}

interface AccountParameters extends PortalProject {
  examplePatient: ExamplePatient;
  medplumClient: MedplumClient;
  patient: WithId<Patient>;
  settings: ExampleSettings;
}

interface SignInParameters {
  examplePatient: ExamplePatient;
  medplumClient: MedplumClient;
  membership: WithId<ProjectMembership>;
  project: WithId<Project>;
  settings: ExampleSettings;
}

interface MultiFactorAuthenticationResetParameters extends SignInParameters {
  user: User;
}

export const DEVELOPMENT_MODE = "development";

const DEVELOPMENT_SETTINGS_FILE = ".env.local";

const PORTAL_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/patient-access-policy.json",
  purpose: "each one's account needs the portal's policy",
};

const FAMILY_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/family-access-policy.json",
  purpose: "an account opens a dependent's record through the family policy",
};

const LIMITED_FAMILY_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/limited-family-access-policy.json",
  purpose:
    "an account the clinic gave limited access to a family member's record holds the limited policy, and the loader must tell it from any other",
};

const SET_PASSWORD_PATH = "admin/projects/setpassword";

const IF_MATCH_HEADER = "If-Match";

const VARIABLE_NAME = {
  CLIENT_IDENTIFIER: "MEDPLUM_CLIENT_IDENTIFIER",
  CLIENT_SECRET: "MEDPLUM_CLIENT_SECRET",
  PATIENT_PASSWORD: "EXAMPLE_PATIENT_PASSWORD",
  PROJECT_IDENTIFIER: "VITE_MEDPLUM_PROJECT_IDENTIFIER",
  SERVER_ADDRESS: "VITE_MEDPLUM_SERVER_ADDRESS",
} as const;

const MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE =
  "Turned off the multi-factor authentication on their account.";
const PASSWORD_SET_MESSAGE = `Set their password to ${VARIABLE_NAME.PATIENT_PASSWORD}.`;
const SIGN_IN_INSTRUCTION = `Sign in to the portal with any of these emails and ${VARIABLE_NAME.PATIENT_PASSWORD}.`;

const DEPENDENT_APPROVAL_BASIS = "Parent of a minor";
const DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM =
  "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/example/dependents";
const AGE_OF_MAJORITY_IN_YEARS = 18;

const nameSettingsFile = (mode: string): string =>
  mode === DEVELOPMENT_MODE ? DEVELOPMENT_SETTINGS_FILE : `.env.${mode}.local`;

export const readSettings = ({
  environment,
  mode,
}: ReadSettingsParameters): ExampleSettings => {
  const readRequiredVariable = (name: string): string => {
    const value = environment[name];
    if (!value) {
      throw new Error(
        `Set ${name} in ${nameSettingsFile(mode)}. The README's "Example data" section says what it holds.`,
      );
    }
    return value;
  };
  return {
    clientIdentifier: readRequiredVariable(VARIABLE_NAME.CLIENT_IDENTIFIER),
    clientSecret: readRequiredVariable(VARIABLE_NAME.CLIENT_SECRET),
    patientPassword: readRequiredVariable(VARIABLE_NAME.PATIENT_PASSWORD),
    portalProjectIdentifier: readRequiredVariable(
      VARIABLE_NAME.PROJECT_IDENTIFIER,
    ),
    serverAddress: readRequiredVariable(VARIABLE_NAME.SERVER_ADDRESS),
  };
};

const formatPatientName = ({ firstName, lastName }: PatientName): string =>
  `${firstName} ${lastName}`;

const describeExamplePatient = ({
  filePath,
  name,
}: ExamplePatient | ExampleDependent): string =>
  `${formatPatientName(name)} in ${filePath}`;

const readExamplePatient = (
  { bundle, filePath }: ExampleBundle,
  day: Temporal.PlainDate,
): ExamplePatient => {
  try {
    return {
      bundle: moveDatesToDay(bundle, day),
      email: readPatientEmail(bundle),
      filePath,
      name: readPatientName(bundle),
    };
  } catch (error) {
    throw new Error(
      `Loading stopped before writing anything, at ${filePath}: ${normalizeErrorString(error)}`,
      { cause: error },
    );
  }
};

const assertEveryEmailIsOwn = (examplePatients: ExamplePatient[]): void => {
  for (const examplePatient of examplePatients) {
    const email = examplePatient.email.toLowerCase();
    const otherPatient = examplePatients.find(
      (candidate) =>
        candidate !== examplePatient && candidate.email.toLowerCase() === email,
    );
    if (otherPatient) {
      throw new Error(
        `${describeExamplePatient(examplePatient)} and ${describeExamplePatient(otherPatient)} have the same email, ${email}, and each needs an account of their own. Give each patient their own email.`,
      );
    }
  }
};

const readExamplePatients = (
  exampleBundles: ExampleBundle[],
  day: Temporal.PlainDate,
): ExamplePatient[] => {
  const examplePatients = exampleBundles.map((exampleBundle) =>
    readExamplePatient(exampleBundle, day),
  );
  assertEveryEmailIsOwn(examplePatients);
  return examplePatients;
};

const findAccountPatient = (
  examplePatients: ExamplePatient[],
  email: string,
): ExamplePatient => {
  const accountPatient = examplePatients.find(
    (examplePatient) =>
      examplePatient.email.toLowerCase() === email.toLowerCase(),
  );
  if (!accountPatient) {
    throw new Error(
      `their contact's email, ${email}, belongs to no example patient, so no account would open their record. Give them the email of the example patient who looks after them.`,
    );
  }
  return accountPatient;
};

const readExampleDependent = (
  { bundle, filePath }: ExampleBundle,
  day: Temporal.PlainDate,
  examplePatients: ExamplePatient[],
): ExampleDependent => {
  try {
    return {
      accountPatient: findAccountPatient(
        examplePatients,
        readContactEmail(bundle),
      ),
      bundle: moveDatesToDay(bundle, day),
      filePath,
      name: readPatientName(bundle),
    };
  } catch (error) {
    throw new Error(
      `Loading stopped before writing anything, at ${filePath}: ${normalizeErrorString(error)}`,
      { cause: error },
    );
  }
};

const readPortalProject = async (
  medplumClient: MedplumClient,
  portalProjectIdentifier: string,
): Promise<WithId<Project>> => {
  const projectIdentifier = medplumClient.getProject()?.id;
  if (projectIdentifier !== portalProjectIdentifier) {
    throw new Error(
      `The client application belongs to project ${projectIdentifier}, not to the portal's project ${portalProjectIdentifier} in ${VARIABLE_NAME.PROJECT_IDENTIFIER}. Create the client in the portal's project.`,
    );
  }
  return medplumClient.readResource(RESOURCE_TYPE.PROJECT, projectIdentifier);
};

const readAccessPolicyName = async ({
  path,
}: AccessPolicyFile): Promise<string> => {
  const { name } = JSON.parse(
    await readFile(join(import.meta.dirname, "..", path), "utf8"),
  ) as AccessPolicy;
  if (!name) {
    throw new Error(
      `${path} needs a name: the loader finds the policy in the project by it.`,
    );
  }
  return name;
};

const describeAccessPolicyCount = (count: number): string =>
  count === 0 ? "no access policy" : `${count} access policies`;

const findAccessPolicy = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
  accessPolicyFile: AccessPolicyFile,
): Promise<WithId<AccessPolicy>> => {
  const name = await readAccessPolicyName(accessPolicyFile);
  const searchRequest: SearchRequest<AccessPolicy> = {
    resourceType: RESOURCE_TYPE.ACCESS_POLICY,
    filters: [
      {
        code: SEARCH_PARAMETER.NAME,
        operator: Operator.EXACT,
        value: escapeSearchValue(name),
      },
    ],
  };
  const accessPolicies = await medplumClient.searchResources(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
  if (accessPolicies.length !== 1) {
    throw new Error(
      `Project ${project.name} has ${describeAccessPolicyCount(accessPolicies.length)} named "${name}", the name in ${accessPolicyFile.path}, so the example patients were not loaded: ${accessPolicyFile.purpose}. Keep exactly one, set up as the README's "Patient access" section describes, then load again.`,
    );
  }
  return accessPolicies[0];
};

const findPortalAccessPolicies = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
): Promise<PortalAccessPolicies> => ({
  accessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    PORTAL_ACCESS_POLICY_FILE,
  ),
  familyAccessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    FAMILY_ACCESS_POLICY_FILE,
  ),
  limitedFamilyAccessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    LIMITED_FAMILY_ACCESS_POLICY_FILE,
  ),
});

const listMembershipAccessPolicies = ({
  accessPolicy,
  access = [],
}: ProjectMembership): (string | undefined)[] => [
  ...(accessPolicy ? [accessPolicy.reference] : []),
  ...access.map(({ policy }) => policy.reference),
];

const assertMembershipHasOnlyPortalAccessPolicies = (
  membership: ProjectMembership,
  {
    accessPolicy,
    examplePatient,
    familyAccessPolicy,
    limitedFamilyAccessPolicy,
  }: AccountParameters,
): void => {
  const membershipAccessPolicies = listMembershipAccessPolicies(membership);
  const patientName = formatPatientName(examplePatient.name);
  if (membershipAccessPolicies.length === 0) {
    throw new Error(
      `${patientName}'s records loaded, but their account has no access policy, so they can read every record in the project. Give their project membership the portal's policy, as the README's "Patient access" section describes, then load again.`,
    );
  }
  if (membership.admin) {
    throw new Error(
      `${patientName}'s records loaded, but their account is a project admin, which lets them change the portal's access policy and every membership in the project, so their sign-in was left as it is. Uncheck "Admin" on their project membership, then load again.`,
    );
  }
  const portalAccessPolicies = [
    accessPolicy,
    familyAccessPolicy,
    limitedFamilyAccessPolicy,
  ].map((portalAccessPolicy) => getReferenceString(portalAccessPolicy));
  if (
    membershipAccessPolicies.some(
      (membershipAccessPolicy) =>
        !membershipAccessPolicy ||
        !portalAccessPolicies.includes(membershipAccessPolicy),
    )
  ) {
    throw new Error(
      `${patientName}'s records loaded, but their account has an access policy other than the portal's "${accessPolicy.name}", "${familyAccessPolicy.name}" and "${limitedFamilyAccessPolicy.name}", which may let them read or change records the portal's policies keep from them, so their sign-in was left as it is. Give their project membership only the portal's policies, as the README's "Patient access" section describes, then load again.`,
    );
  }
};

const findMembership = async (
  medplumClient: MedplumClient,
  patient: WithId<Patient>,
): Promise<WithId<ProjectMembership> | undefined> => {
  const searchRequest: SearchRequest<ProjectMembership> = {
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    filters: [
      {
        code: SEARCH_PARAMETER.PROFILE,
        operator: Operator.EQUALS,
        value: getReferenceString(patient),
      },
    ],
  };
  return medplumClient.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const findProjectUser = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
  email: string,
): Promise<WithId<User> | undefined> => {
  const searchRequest: SearchRequest<User> = {
    resourceType: RESOURCE_TYPE.USER,
    filters: [
      {
        code: SEARCH_PARAMETER.EMAIL,
        operator: Operator.EXACT,
        value: escapeSearchValue(email.toLowerCase()),
      },
      {
        code: SEARCH_PARAMETER.PROJECT,
        operator: Operator.EQUALS,
        value: getReferenceString(project),
      },
    ],
  };
  return medplumClient.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const findAccountUser = async ({
  examplePatient,
  medplumClient,
  membership,
  project,
}: SignInParameters): Promise<WithId<User>> => {
  const user = await findProjectUser(
    medplumClient,
    project,
    examplePatient.email,
  );
  if (!user || membership.user.reference !== getReferenceString(user)) {
    throw new Error(
      `${formatPatientName(examplePatient.name)}'s account does not belong to the user with ${examplePatient.email} in project ${project.name}, the email in their record, so their sign-in was left as it is. Set the email in their record back to their account's email, or remove their project membership so that the next load invites them with the email in their record.`,
    );
  }
  return user;
};

const buildMultiFactorAuthenticationResetPath = (
  project: WithId<Project>,
  membership: WithId<ProjectMembership>,
): string => `admin/projects/${project.id}/members/${membership.id}/mfa/reset`;

const listMultiFactorAuthenticationMethods = (
  user: User,
): NonNullable<User["mfaMethod"]> => {
  if (user.mfaMethod?.length) {
    return user.mfaMethod;
  }
  return user.mfaEnrolled ? [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP] : [];
};

const resetMultiFactorAuthentication = async ({
  medplumClient,
  membership,
  project,
  user,
}: MultiFactorAuthenticationResetParameters): Promise<boolean> => {
  const methods = listMultiFactorAuthenticationMethods(user);
  // Each reset rewrites the user's remaining methods, so the resets run one at a time.
  for (const method of methods) {
    await medplumClient.post(
      buildMultiFactorAuthenticationResetPath(project, membership),
      { method },
    );
  }
  return methods.length > 0;
};

const setPassword = async ({
  examplePatient,
  medplumClient,
  settings,
}: SignInParameters): Promise<void> => {
  try {
    await medplumClient.post(SET_PASSWORD_PATH, {
      email: examplePatient.email,
      password: settings.patientPassword,
    });
  } catch (error) {
    throw new Error(
      `Medplum did not set ${formatPatientName(examplePatient.name)}'s password to ${VARIABLE_NAME.PATIENT_PASSWORD}, and answered: ${normalizeErrorString(error)}. If it found the password in a breach database, choose another one, then load again.`,
      { cause: error },
    );
  }
};

const restoreSignIn = async (
  parameters: SignInParameters,
): Promise<string[]> => {
  const user = await findAccountUser(parameters);
  const multiFactorAuthenticationWasReset =
    await resetMultiFactorAuthentication({ ...parameters, user });
  await setPassword(parameters);
  return multiFactorAuthenticationWasReset
    ? [MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE, PASSWORD_SET_MESSAGE]
    : [PASSWORD_SET_MESSAGE];
};

const invitePatient = async ({
  accessPolicy,
  examplePatient,
  medplumClient,
  patient,
  project,
}: AccountParameters): Promise<WithId<ProjectMembership>> => {
  const invitation = await medplumClient.invite(project.id, {
    resourceType: RESOURCE_TYPE.PATIENT,
    ...examplePatient.name,
    email: examplePatient.email,
    sendEmail: false,
    membership: {
      profile: createReference(patient),
      accessPolicy: createReference(accessPolicy),
    },
  });
  if (
    !isResource<WithId<ProjectMembership>>(
      invitation,
      RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    )
  ) {
    throw new Error(
      `Medplum invited ${formatPatientName(examplePatient.name)} but did not return their project membership, so their password was not set. Load again to set it.`,
    );
  }
  return invitation;
};

const createOrRestoreAccount = async (
  parameters: AccountParameters,
): Promise<Account> => {
  const existingMembership = await findMembership(
    parameters.medplumClient,
    parameters.patient,
  );
  const membership = existingMembership ?? (await invitePatient(parameters));
  assertMembershipHasOnlyPortalAccessPolicies(membership, parameters);
  const signInMessages = await restoreSignIn({ ...parameters, membership });
  const { email, name } = parameters.examplePatient;
  const accountMessage = existingMembership
    ? `${formatPatientName(name)} already has an account, ${email}.`
    : `Invited ${formatPatientName(name)}, ${email}.`;
  return {
    membership,
    message: [accountMessage, ...signInMessages].join(" "),
  };
};

const loadExamplePatient = async (
  examplePatient: ExamplePatient,
  { medplumClient, report, settings }: LoadExampleDataParameters,
  portalProject: PortalProject,
): Promise<PatientAccount> => {
  const response = await medplumClient.executeBatch(examplePatient.bundle);
  assertEveryEntrySucceeded(response);
  report(
    `Loaded ${response.entry?.length ?? 0} example resources for ${formatPatientName(examplePatient.name)} into project ${portalProject.project.name}.`,
  );
  const patient = findPatient(response);
  const { membership, message } = await createOrRestoreAccount({
    ...portalProject,
    examplePatient,
    medplumClient,
    patient,
    settings,
  });
  report(message);
  return { membership, patient };
};

const namesDependent = (
  { parameter }: ProjectMembershipAccess,
  dependent: WithId<Patient>,
): boolean =>
  Boolean(
    parameter?.some(
      ({ name, valueReference }) =>
        name === ACCESS_POLICY_PARAMETER.PATIENT &&
        valueReference?.reference === getReferenceString(dependent),
    ),
  );

const grantDependent = async ({
  dependent,
  familyAccessPolicy,
  medplumClient,
  membership,
}: DependentGrantParameters): Promise<boolean> => {
  const currentMembership = await medplumClient.readResource(
    RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    membership.id,
  );
  const access = currentMembership.access ?? [];
  const dependentEntries = access.filter((entry) =>
    namesDependent(entry, dependent),
  );
  if (
    dependentEntries.length === 1 &&
    dependentEntries[0].policy.reference ===
      getReferenceString(familyAccessPolicy)
  ) {
    return false;
  }
  await medplumClient.updateResource(
    {
      ...currentMembership,
      access: [
        ...access.filter((entry) => !namesDependent(entry, dependent)),
        {
          policy: createReference(familyAccessPolicy),
          parameter: [
            {
              name: ACCESS_POLICY_PARAMETER.PATIENT,
              valueReference: createReference(dependent),
            },
          ],
        },
      ],
    },
    {
      headers: {
        [IF_MATCH_HEADER]: `W/"${currentMembership.meta?.versionId}"`,
      },
    },
  );
  return true;
};

const findEighteenthBirthday = (birthDate: string | undefined) =>
  birthDate
    ? Temporal.PlainDate.from(birthDate)
        .add({ years: AGE_OF_MAJORITY_IN_YEARS })
        .toString()
    : undefined;

const buildDependentApproval = ({
  accountPatient,
  day,
  dependent,
}: DependentApprovalParameters): Consent => ({
  resourceType: RESOURCE_TYPE.CONSENT,
  identifier: [
    {
      system: DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM,
      value: getReferenceString(dependent),
    },
  ],
  status: CONSENT_STATUS.ACTIVE,
  scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
  category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
  patient: createReference(dependent),
  dateTime: day.toString(),
  sourceAttachment: { title: DEPENDENT_APPROVAL_BASIS },
  policyRule: { coding: [CONSENT_CODING.OPT_IN] },
  policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
  provision: {
    period: {
      start: day.toString(),
      end: findEighteenthBirthday(dependent.birthDate),
    },
    actor: [
      {
        role: { coding: [FAMILY_ROLE.PARENT] },
        reference: createReference(accountPatient),
      },
    ],
  },
});

const recordDependentApproval = async (
  parameters: DependentApprovalParameters,
): Promise<void> => {
  const searchRequest: SearchRequest<Consent> = {
    resourceType: RESOURCE_TYPE.CONSENT,
    filters: [
      {
        code: SEARCH_PARAMETER.IDENTIFIER,
        operator: Operator.EQUALS,
        value: formatSearchToken(
          DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM,
          getReferenceString(parameters.dependent),
        ),
      },
    ],
  };
  await parameters.medplumClient.upsertResource(
    buildDependentApproval(parameters),
    formatSearchQuery(searchRequest),
  );
};

const loadExampleDependent = async (
  exampleDependent: ExampleDependent,
  { day, medplumClient, report }: LoadExampleDataParameters,
  account: DependentAccount,
): Promise<void> => {
  const response = await medplumClient.executeBatch(exampleDependent.bundle);
  assertEveryEntrySucceeded(response);
  const dependentName = formatPatientName(exampleDependent.name);
  const accountName = formatPatientName(account.name);
  report(
    `Loaded ${response.entry?.length ?? 0} example resources for ${dependentName}, a dependent of ${accountName}.`,
  );
  const dependent = findPatient(response);
  const wasGranted = await grantDependent({
    ...account,
    dependent,
    medplumClient,
  });
  report(
    wasGranted
      ? `Gave ${accountName}'s account family access to ${dependentName}'s record.`
      : `${accountName}'s account already has family access to ${dependentName}'s record.`,
  );
  await recordDependentApproval({
    accountPatient: account.patient,
    day,
    dependent,
    medplumClient,
  });
  report(
    `Recorded the clinic's approval of ${accountName}'s access to ${dependentName}'s record, as a parent of a minor.`,
  );
};

const stopAt = (
  exampleRecord: ExamplePatient | ExampleDependent,
  error: unknown,
): Error =>
  new Error(
    `Loading stopped at ${describeExamplePatient(exampleRecord)}: ${normalizeErrorString(error)}`,
    { cause: error },
  );

const loadExamplePatientOrStop = async (
  examplePatient: ExamplePatient,
  parameters: LoadExampleDataParameters,
  portalProject: PortalProject,
): Promise<PatientAccount> => {
  try {
    return await loadExamplePatient(examplePatient, parameters, portalProject);
  } catch (error) {
    throw stopAt(examplePatient, error);
  }
};

const loadExampleDependentOrStop = async (
  exampleDependent: ExampleDependent,
  parameters: LoadExampleDataParameters,
  account: DependentAccount,
): Promise<void> => {
  try {
    await loadExampleDependent(exampleDependent, parameters, account);
  } catch (error) {
    throw stopAt(exampleDependent, error);
  }
};

export const loadExampleData = async (
  parameters: LoadExampleDataParameters,
): Promise<void> => {
  const {
    day,
    dependentBundles,
    exampleBundles,
    medplumClient,
    report,
    settings,
  } = parameters;
  const examplePatients = readExamplePatients(exampleBundles, day);
  const exampleDependents = dependentBundles.map((dependentBundle) =>
    readExampleDependent(dependentBundle, day, examplePatients),
  );
  const project = await readPortalProject(
    medplumClient,
    settings.portalProjectIdentifier,
  );
  const accessPolicies = await findPortalAccessPolicies(medplumClient, project);
  // A failure must stop the load before the next patient is written, and each patient's report lines must stay together.
  for (const examplePatient of examplePatients) {
    const { membership, patient } = await loadExamplePatientOrStop(
      examplePatient,
      parameters,
      { ...accessPolicies, project },
    );
    const ownDependents = exampleDependents.filter(
      ({ accountPatient }) => accountPatient === examplePatient,
    );
    for (const exampleDependent of ownDependents) {
      await loadExampleDependentOrStop(exampleDependent, parameters, {
        familyAccessPolicy: accessPolicies.familyAccessPolicy,
        membership,
        name: examplePatient.name,
        patient,
      });
    }
  }
  report(SIGN_IN_INSTRUCTION);
};
