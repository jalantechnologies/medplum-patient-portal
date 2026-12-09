import {
  badRequest,
  createReference,
  escapeSearchValue,
  formatSearchQuery,
  getReferenceString,
  getStatus,
  OperationOutcomeError,
  Operator,
  type SearchRequest,
  validateResource,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Consent,
  Patient,
  Project,
  ProjectMembership,
  ProjectMembershipAccess,
  Reference,
  User,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

import {
  ACCESS_POLICY_PARAMETER,
  BUNDLE_TYPE,
  CONSENT_CODING,
  CONSENT_STATUS,
  CONTACT_POINT_SYSTEM,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  USER_MULTI_FACTOR_AUTHENTICATION_METHOD,
} from "../src/apps/frontend/constants/fhir.ts";
import {
  type ExampleBundle,
  findPatient,
  indexFhirDefinitions,
  readDependentBundles,
  readExampleBundles,
  readPatientName,
} from "./example-data.ts";
import {
  DEVELOPMENT_MODE,
  type ExampleSettings,
  loadExampleData,
  readSettings,
} from "./example-loader.ts";

interface PostFailure {
  path: string;
  occurrence?: number;
  failure?: OperationOutcomeError;
}

const DEMO_MODE = "demo";
const LOAD_DAY = Temporal.PlainDate.from("2026-11-17");
const readAccessPolicyFile = async (fileName: string): Promise<AccessPolicy> =>
  JSON.parse(
    await readFile(join(import.meta.dirname, "../data/core", fileName), "utf8"),
  ) as AccessPolicy;
const PORTAL_ACCESS_POLICY = await readAccessPolicyFile(
  "patient-access-policy.json",
);
const FAMILY_ACCESS_POLICY_FILE = await readAccessPolicyFile(
  "family-access-policy.json",
);
const LIMITED_FAMILY_ACCESS_POLICY_FILE = await readAccessPolicyFile(
  "limited-family-access-policy.json",
);
const OTHER_POLICY: Reference<AccessPolicy> = {
  reference: `${RESOURCE_TYPE.ACCESS_POLICY}/other-policy`,
};
const ENVIRONMENT = {
  MEDPLUM_CLIENT_IDENTIFIER: "example-client",
  MEDPLUM_CLIENT_SECRET: "example-secret",
  EXAMPLE_PATIENT_PASSWORD: "example-password",
  VITE_MEDPLUM_PROJECT_IDENTIFIER: "example-project",
  VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
};
const PATIENT_SIGN_IN = {
  email: "eleanor.walsh@example.com",
  password: "example-password",
};
const SECOND_PATIENT_SIGN_IN = {
  email: "maya.thompson@example.com",
  password: "example-password",
};
const REQUEST_FAILURE = new OperationOutcomeError(
  badRequest("Example failure"),
);
const BREACHED_PASSWORD_FAILURE = new OperationOutcomeError(
  badRequest("Password found in breach database"),
);
const ADMINISTRATION_PATH_PREFIX = "admin/";
const SET_PASSWORD_PATH = "admin/projects/setpassword";
const SIGN_IN_INSTRUCTION =
  "Sign in to the portal with any of these emails and EXAMPLE_PATIENT_PASSWORD.";
const PASSWORD_SET_MESSAGE = "Set their password to EXAMPLE_PATIENT_PASSWORD.";
const MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE =
  "Turned off the multi-factor authentication on their account.";
const INVITED_MESSAGE = `Invited Eleanor Walsh, eleanor.walsh@example.com. ${PASSWORD_SET_MESSAGE}`;
const RESTORED_MESSAGE = `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${PASSWORD_SET_MESSAGE}`;

const exampleBundles = await readExampleBundles();

const findExampleBundle = (firstName: string): ExampleBundle => {
  const foundBundle = exampleBundles.find(
    ({ bundle }) => readPatientName(bundle).firstName === firstName,
  );
  if (!foundBundle) {
    throw new Error(`No example bundle holds ${firstName}.`);
  }
  return foundBundle;
};

const [dependentBundle] = await readDependentBundles();
const DEPENDENT_LOADED_MESSAGE = `Loaded ${dependentBundle.bundle.entry?.length} example resources for Theo Walsh, a dependent of Eleanor Walsh.`;
const DEPENDENT_GRANTED_MESSAGE =
  "Gave Eleanor Walsh's account family access to Theo Walsh's record.";
const DEPENDENT_FOUND_MESSAGE =
  "Eleanor Walsh's account already has family access to Theo Walsh's record.";
const DEPENDENT_APPROVAL_MESSAGE =
  "Recorded the clinic's approval of Eleanor Walsh's access to Theo Walsh's record, as a parent of a minor.";

const exampleBundle = findExampleBundle("Eleanor");
const secondBundle = findExampleBundle("Maya");
const thirdBundle = findExampleBundle("Liam");

let medplumClient: MockClient;
let project: WithId<Project>;
let portalAccessPolicy: WithId<AccessPolicy>;
let familyAccessPolicy: WithId<AccessPolicy>;
let limitedFamilyAccessPolicy: WithId<AccessPolicy>;
let settings: ExampleSettings;
let messages: string[];

const copyWithPatientChanges = (
  { bundle, filePath }: ExampleBundle,
  changes: Partial<Patient>,
): ExampleBundle => ({
  bundle: {
    ...bundle,
    entry: bundle.entry?.map((entry) =>
      entry.resource?.resourceType === RESOURCE_TYPE.PATIENT
        ? { ...entry, resource: { ...entry.resource, ...changes } }
        : entry,
    ),
  },
  filePath,
});

const copyWithEmail = (
  patientBundle: ExampleBundle,
  email: string,
): ExampleBundle =>
  copyWithPatientChanges(patientBundle, {
    telecom: [{ system: CONTACT_POINT_SYSTEM.EMAIL, value: email }],
  });

const createPortalAccessPolicy = (): Promise<WithId<AccessPolicy>> =>
  medplumClient.createResource<AccessPolicy>(PORTAL_ACCESS_POLICY);

const readAccountMessage = (): string | undefined => messages.at(-2);

const updateProject = async (changes: Partial<Project>): Promise<void> => {
  project = await medplumClient.updateResource({ ...project, ...changes });
};

const createProjectUser = (email: string): Promise<WithId<User>> =>
  medplumClient.createResource<User>({
    resourceType: RESOURCE_TYPE.USER,
    firstName: "Eleanor",
    lastName: "Walsh",
    email: email.toLowerCase(),
    project: createReference(project),
  });

const findOrCreateProjectUser = async (
  email: string,
): Promise<WithId<User>> => {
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
  const [existingUser] = await medplumClient.searchResources(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
  return existingUser ?? createProjectUser(email);
};

const createFakeMembership: MockClient["invite"] = async (
  _projectIdentifier,
  request,
) =>
  medplumClient.createResource<ProjectMembership>({
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    project: createReference(project),
    user: createReference(await findOrCreateProjectUser(request.email ?? "")),
    accessPolicy: OTHER_POLICY,
    ...request.membership,
    profile: request.membership?.profile as Reference<Patient>,
  });

const fakeInvite = () =>
  vi.spyOn(medplumClient, "invite").mockImplementation(createFakeMembership);

const failSearch = (occurrence: number): void => {
  const searchOne = medplumClient.searchOne.bind(medplumClient);
  const search = vi.spyOn(medplumClient, "searchOne");
  for (let index = 1; index < occurrence; index += 1) {
    search.mockImplementationOnce(searchOne);
  }
  search.mockRejectedValueOnce(REQUEST_FAILURE);
};

const failPost = ({
  path,
  occurrence = 1,
  failure = REQUEST_FAILURE,
}: PostFailure): void => {
  const post = medplumClient.post.bind(medplumClient);
  let calls = 0;
  vi.spyOn(medplumClient, "post").mockImplementation((url, ...rest) => {
    if (url.toString() === path) {
      calls += 1;
      if (calls === occurrence) {
        return Promise.reject(failure);
      }
    }
    return post(url, ...rest);
  });
};

const listAdministrationRequests = (
  post: MockInstance<MockClient["post"]>,
): unknown[][] =>
  post.mock.calls
    .filter(([url]) => url.toString().startsWith(ADMINISTRATION_PATH_PREFIX))
    .map(([url, body]) => [url, body]);

const buildMultiFactorAuthenticationResetPath = (
  membership: WithId<ProjectMembership>,
): string => `admin/projects/${project.id}/members/${membership.id}/mfa/reset`;

const enrollInMultiFactorAuthentication = async (
  membership: ProjectMembership,
  changes: Partial<User>,
): Promise<void> => {
  const user = await medplumClient.readReference(
    membership.user as Reference<User>,
  );
  await medplumClient.updateResource({ ...user, ...changes });
};

const load = (
  bundlesToLoad = [exampleBundle],
  dependentsToLoad: ExampleBundle[] = [],
): Promise<void> =>
  loadExampleData({
    day: LOAD_DAY,
    dependentBundles: dependentsToLoad,
    exampleBundles: bundlesToLoad,
    medplumClient,
    report: (message) => messages.push(message),
    settings,
  });

const loadAndChangeAccount = async (
  changes: Partial<ProjectMembership>,
): Promise<ReturnType<typeof fakeInvite>> => {
  const invite = fakeInvite();
  await load();
  const membership = (await invite.mock.results[0]
    .value) as WithId<ProjectMembership>;
  await medplumClient.updateResource({ ...membership, ...changes });
  messages = [];
  return invite;
};

const loadAccount = async (): Promise<WithId<ProjectMembership>> => {
  const invite = fakeInvite();
  await load();
  messages = [];
  return (await invite.mock.results[0].value) as WithId<ProjectMembership>;
};

beforeAll(() => {
  indexFhirDefinitions();
});

beforeEach(async () => {
  medplumClient = new MockClient();
  const projectIdentifier = medplumClient.getProject()?.id ?? "";
  project = await medplumClient.readResource(
    RESOURCE_TYPE.PROJECT,
    projectIdentifier,
  );
  settings = readSettings({
    environment: {
      ...ENVIRONMENT,
      VITE_MEDPLUM_PROJECT_IDENTIFIER: projectIdentifier,
    },
    mode: DEVELOPMENT_MODE,
  });
  messages = [];
  portalAccessPolicy = await createPortalAccessPolicy();
  familyAccessPolicy = await medplumClient.createResource<AccessPolicy>(
    FAMILY_ACCESS_POLICY_FILE,
  );
  limitedFamilyAccessPolicy = await medplumClient.createResource<AccessPolicy>(
    LIMITED_FAMILY_ACCESS_POLICY_FILE,
  );
  await updateProject({
    defaultAccessPolicies: [
      {
        profileType: RESOURCE_TYPE.PATIENT,
        accessPolicy: OTHER_POLICY,
      },
    ],
  });
});

describe("readSettings", () => {
  it("should read every variable the loader needs", () => {
    expect(
      readSettings({ environment: ENVIRONMENT, mode: DEVELOPMENT_MODE }),
    ).toEqual({
      clientIdentifier: "example-client",
      clientSecret: "example-secret",
      patientPassword: "example-password",
      portalProjectIdentifier: "example-project",
      serverAddress: "http://localhost:8103/",
    });
  });

  it.each([undefined, ""])(
    "names a variable that is %j, as one copied from .env.example is, and .env.local to set it in",
    (value) => {
      expect(() =>
        readSettings({
          environment: { ...ENVIRONMENT, EXAMPLE_PATIENT_PASSWORD: value },
          mode: DEVELOPMENT_MODE,
        }),
      ).toThrow(
        'Set EXAMPLE_PATIENT_PASSWORD in .env.local. The README\'s "Example data" section says what it holds.',
      );
    },
  );

  it("names the mode's own file for a variable missing in another mode, so a demo value stays out of .env.local", () => {
    expect(() =>
      readSettings({
        environment: { ...ENVIRONMENT, MEDPLUM_CLIENT_SECRET: undefined },
        mode: DEMO_MODE,
      }),
    ).toThrow(
      'Set MEDPLUM_CLIENT_SECRET in .env.demo.local. The README\'s "Example data" section says what it holds.',
    );
  });
});

describe("loadExampleData", () => {
  it("should load the records moved to the load day, invites the patient to their own record with the portal's access policy and the email in their record, and sets their password", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();
    const post = vi.spyOn(medplumClient, "post");

    await load();

    const [[sentBundle]] = executeBatch.mock.calls;
    const patient = findPatient(await executeBatch.mock.results[0].value);
    expect(sentBundle.timestamp).toBe("2026-11-17T00:00:00-06:00");
    expect(invite).toHaveBeenCalledWith(project.id, {
      resourceType: RESOURCE_TYPE.PATIENT,
      firstName: "Eleanor",
      lastName: "Walsh",
      email: "eleanor.walsh@example.com",
      sendEmail: false,
      membership: {
        profile: createReference(patient),
        accessPolicy: createReference(portalAccessPolicy),
      },
    });
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should give a new patient the portal's access policy, not the project's own default, which may grant more", async () => {
    const membership = await loadAccount();

    expect(membership.accessPolicy?.reference).toBe(
      getReferenceString(portalAccessPolicy),
    );
  });

  it("should find the portal's access policy by the exact name in its file", async () => {
    fakeInvite();
    const searchResources = vi.spyOn(medplumClient, "searchResources");

    await load();

    expect(searchResources).toHaveBeenCalledWith(
      RESOURCE_TYPE.ACCESS_POLICY,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.ACCESS_POLICY,
        filters: [
          {
            code: SEARCH_PARAMETER.NAME,
            operator: Operator.EXACT,
            value: "Patient Portal Access Policy",
          },
        ],
      }),
    );
  });

  it("should load each patient in turn and gives each their own account and password", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();
    const post = vi.spyOn(medplumClient, "post");

    await load([exampleBundle, secondBundle]);

    expect(
      executeBatch.mock.calls.map(([bundle]) => readPatientName(bundle)),
    ).toEqual([
      { firstName: "Eleanor", lastName: "Walsh" },
      { firstName: "Maya", lastName: "Thompson" },
    ]);
    expect(invite.mock.calls.map(([, request]) => request.email)).toEqual([
      "eleanor.walsh@example.com",
      "maya.thompson@example.com",
    ]);
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
      [SET_PASSWORD_PATH, SECOND_PATIENT_SIGN_IN],
    ]);
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      `Loaded ${secondBundle.bundle.entry?.length} example resources for Maya Thompson into project ${project.name}.`,
      `Invited Maya Thompson, maya.thompson@example.com. ${PASSWORD_SET_MESSAGE}`,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should stop at the first patient Medplum refuses a record of, before loading the next", async () => {
    const executeBatch = vi
      .spyOn(medplumClient, "executeBatch")
      .mockRejectedValueOnce(REQUEST_FAILURE);

    await expect(load([exampleBundle, secondBundle])).rejects.toThrow(
      REQUEST_FAILURE.message,
    );
    expect(executeBatch).toHaveBeenCalledTimes(1);
  });

  it.each<[string, (invite: ReturnType<typeof fakeInvite>) => void]>([
    [
      "loading their records",
      () => {
        const executeBatch = medplumClient.executeBatch.bind(medplumClient);
        vi.spyOn(medplumClient, "executeBatch")
          .mockImplementationOnce(executeBatch)
          .mockRejectedValueOnce(REQUEST_FAILURE);
      },
    ],
    ["looking for their account", () => failSearch(3)],
    [
      "inviting them",
      (invite) => {
        invite
          .mockImplementationOnce(createFakeMembership)
          .mockRejectedValueOnce(REQUEST_FAILURE);
      },
    ],
    ["looking for their user", () => failSearch(4)],
    [
      "setting their password",
      () => failPost({ path: SET_PASSWORD_PATH, occurrence: 2 }),
    ],
  ])(
    "should stop at a failure while %s for the second patient, keeping the first patient's account and loading no one after",
    async (_step, failRequest) => {
      const invite = fakeInvite();
      failRequest(invite);

      await expect(
        load([exampleBundle, secondBundle, thirdBundle]),
      ).rejects.toThrow(
        /^Loading stopped at Maya Thompson in data\/example\/maya-thompson\.json: .*Example failure/,
      );
      expect(messages.slice(0, 2)).toEqual([
        `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
        INVITED_MESSAGE,
      ]);
      expect(messages.join(" ")).not.toContain("Liam Carter");
      expect(invite.mock.calls.map(([, request]) => request.email)).toEqual(
        expect.not.arrayContaining(["liam.carter@example.com"]),
      );
    },
  );

  it("should keep the account on a second load, and sets its password again", async () => {
    const invite = fakeInvite();
    await load();
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(invite).toHaveBeenCalledTimes(1);
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(RESTORED_MESSAGE);
  });

  it("should stop before changing the sign-in of an account whose user is not the project's user with their email", async () => {
    await loadAndChangeAccount({
      user: { reference: `${RESOURCE_TYPE.USER}/another-user` },
    });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      `Eleanor Walsh's account does not belong to the user with eleanor.walsh@example.com in project ${project.name}, the email in their record, so their sign-in was left as it is.`,
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should stop before changing the sign-in of an account after the email in the patient's record changed", async () => {
    await loadAccount();
    const post = vi.spyOn(medplumClient, "post");

    await expect(
      load([copyWithEmail(exampleBundle, "eleanor.walsh2@example.com")]),
    ).rejects.toThrow(
      `Eleanor Walsh's account does not belong to the user with eleanor.walsh2@example.com in project ${project.name}, the email in their record, so their sign-in was left as it is.`,
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("refuses a client application from another project before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    settings = { ...settings, portalProjectIdentifier: "another-project" };

    await expect(load()).rejects.toThrow(
      `The client application belongs to project ${project.id}, not to the portal's project another-project in VITE_MEDPLUM_PROJECT_IDENTIFIER.`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a project with no access policy named as the portal's file names it, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await medplumClient.deleteResource(
      RESOURCE_TYPE.ACCESS_POLICY,
      portalAccessPolicy.id,
    );

    await expect(load()).rejects.toThrow(
      `Project ${project.name} has no access policy named "Patient Portal Access Policy", the name in data/core/patient-access-policy.json, so the example patients were not loaded`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it.each([
    [
      "family",
      () => familyAccessPolicy,
      `no access policy named "Patient Portal Family Access Policy", the name in data/core/family-access-policy.json, so the example patients were not loaded: an account opens a dependent's record through the family policy`,
    ],
    [
      "limited family",
      () => limitedFamilyAccessPolicy,
      `no access policy named "Patient Portal Limited Family Access Policy", the name in data/core/limited-family-access-policy.json, so the example patients were not loaded: an account the clinic gave limited access to a family member's record holds the limited policy`,
    ],
  ])(
    "should refuse a project with no %s access policy, before loading anything",
    async (_policyKind, readAccessPolicy, message) => {
      const executeBatch = vi.spyOn(medplumClient, "executeBatch");
      await medplumClient.deleteResource(
        RESOURCE_TYPE.ACCESS_POLICY,
        readAccessPolicy().id,
      );

      await expect(load()).rejects.toThrow(
        `Project ${project.name} has ${message}`,
      );
      expect(executeBatch).not.toHaveBeenCalled();
    },
  );

  it("should refuse a project with two access policies of the portal's name, since it cannot tell which is the portal's, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await createPortalAccessPolicy();

    await expect(load()).rejects.toThrow(
      `Project ${project.name} has 2 access policies named "Patient Portal Access Policy"`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient with no name before loading anything, even when another patient comes first", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        copyWithPatientChanges(exampleBundle, { name: undefined }),
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: The example patient needs a given and a family name",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient with no email in their record before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        copyWithPatientChanges(exampleBundle, { telecom: undefined }),
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: Example patient Eleanor Walsh needs an email in the telecom of their record",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient whose dates cannot move before loading anything, even when another patient comes first", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        {
          ...exampleBundle,
          bundle: { ...exampleBundle.bundle, timestamp: undefined },
        },
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: The example bundle needs a timestamp to move dates from.",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse two patients with one email, whatever its case, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        exampleBundle,
        copyWithEmail(secondBundle, "Eleanor.Walsh@example.com"),
      ]),
    ).rejects.toThrow(
      "Eleanor Walsh in data/example/eleanor-walsh.json and Maya Thompson in data/example/maya-thompson.json have the same email, eleanor.walsh@example.com, and each needs an account of their own.",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should stop before the account step when Medplum refuses a record", async () => {
    const invite = fakeInvite();
    vi.spyOn(medplumClient, "executeBatch").mockResolvedValue({
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
      entry: [
        {
          response: {
            status: String(getStatus(REQUEST_FAILURE.outcome)),
            outcome: REQUEST_FAILURE.outcome,
          },
        },
      ],
    });

    await expect(load()).rejects.toThrow(
      "Loading stopped at Eleanor Walsh in data/example/eleanor-walsh.json: Medplum refused part of the example data: Example failure",
    );
    expect(invite).not.toHaveBeenCalled();
  });

  it("should refuse an account that has no access policy, since it could read every record, before changing its sign-in", async () => {
    const invite = await loadAndChangeAccount({ accessPolicy: undefined });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Eleanor Walsh's records loaded, but their account has no access policy",
    );
    expect(invite).toHaveBeenCalledTimes(1);
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it.each<[string, Partial<ProjectMembership>]>([
    ["another access policy", { accessPolicy: OTHER_POLICY }],
    [
      "an Access entry with another policy",
      { access: [{ policy: OTHER_POLICY }] },
    ],
  ])(
    "should refuse an account with %s, which may grant more than the portal's, before changing its sign-in",
    async (_case, changes) => {
      await loadAndChangeAccount(changes);
      const post = vi.spyOn(medplumClient, "post");

      await expect(load()).rejects.toThrow(
        `Eleanor Walsh's records loaded, but their account has an access policy other than the portal's "Patient Portal Access Policy", "Patient Portal Family Access Policy" and "Patient Portal Limited Family Access Policy"`,
      );
      expect(listAdministrationRequests(post)).toEqual([]);
    },
  );

  it("should refuse a project admin account, which can change the portal's access policy and every membership, before changing its sign-in", async () => {
    await loadAndChangeAccount({ admin: true });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Eleanor Walsh's records loaded, but their account is a project admin",
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should keep an account whose access comes from Access entries with the portal's policies, as one opening family members' records with full and limited access does", async () => {
    const invite = await loadAndChangeAccount({
      accessPolicy: undefined,
      access: [
        { policy: createReference(portalAccessPolicy) },
        { policy: createReference(familyAccessPolicy) },
        { policy: createReference(limitedFamilyAccessPolicy) },
      ],
    });

    await load();

    expect(invite).toHaveBeenCalledTimes(1);
    expect(readAccountMessage()).toBe(RESTORED_MESSAGE);
  });

  it("should set the password of the user with the patient's email who is already in the project, which Medplum's invite reuses", async () => {
    fakeInvite();
    const searchOne = vi.spyOn(medplumClient, "searchOne");
    const post = vi.spyOn(medplumClient, "post");
    await createProjectUser("eleanor.walsh@example.com");

    await load();

    expect(searchOne).toHaveBeenCalledWith(
      RESOURCE_TYPE.USER,
      expect.stringContaining(encodeURIComponent("eleanor.walsh@example.com")),
    );
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(INVITED_MESSAGE);
  });

  it("should turn off multi-factor authentication a visitor turned on before setting the password, so a refused password still leaves it off", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, {
      mfaEnrolled: true,
      mfaMethod: [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(
      `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("turns off each method of multi-factor authentication, one after the other", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, {
      mfaEnrolled: true,
      mfaMethod: [
        USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP,
        USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL,
      ],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
  });

  it("turns off an authenticator enrolled before Medplum listed methods", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, { mfaEnrolled: true });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(post).toHaveBeenCalledWith(
      buildMultiFactorAuthenticationResetPath(membership),
      { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
    );
  });

  it("should turn off multi-factor authentication on the user with the patient's email who is already in the project", async () => {
    const invite = fakeInvite();
    const user = await createProjectUser("eleanor.walsh@example.com");
    await medplumClient.updateResource({
      ...user,
      mfaEnrolled: true,
      mfaMethod: [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    const membership = (await invite.mock.results[0]
      .value) as WithId<ProjectMembership>;
    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(
      `Invited Eleanor Walsh, eleanor.walsh@example.com. ${MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("should stop before setting a password when Medplum returns no membership for the invitation", async () => {
    vi.spyOn(medplumClient, "invite").mockResolvedValueOnce(
      badRequest("Example failure"),
    );
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Medplum invited Eleanor Walsh but did not return their project membership, so their password was not set. Load again to set it.",
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should stop the first load when Medplum refuses the password, as it refuses one found in a breach database, and names the variable to change", async () => {
    fakeInvite();
    failPost({
      path: SET_PASSWORD_PATH,
      failure: BREACHED_PASSWORD_FAILURE,
    });

    await expect(load()).rejects.toMatchObject({
      message:
        "Loading stopped at Eleanor Walsh in data/example/eleanor-walsh.json: Medplum did not set Eleanor Walsh's password to EXAMPLE_PATIENT_PASSWORD, and answered: Password found in breach database. If it found the password in a breach database, choose another one, then load again.",
      cause: { cause: BREACHED_PASSWORD_FAILURE },
    });
  });

  it.each([
    [
      "reading the project",
      () =>
        vi
          .spyOn(medplumClient, "readResource")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    [
      "looking for the portal's access policy",
      () =>
        vi
          .spyOn(medplumClient, "searchResources")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    [
      "loading the records",
      () =>
        vi
          .spyOn(medplumClient, "executeBatch")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    ["looking for their account", () => failSearch(1)],
    [
      "inviting them",
      () =>
        vi
          .spyOn(medplumClient, "invite")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    ["looking for their user", () => failSearch(2)],
    ["setting their password", () => failPost({ path: SET_PASSWORD_PATH })],
  ])(
    "should report a failure while %s on the first load",
    async (_step, failRequest) => {
      fakeInvite();
      failRequest();

      await expect(load()).rejects.toThrow(REQUEST_FAILURE.message);
    },
  );

  it.each<[string, (membership: WithId<ProjectMembership>) => void]>([
    ["looking for their user", () => failSearch(2)],
    [
      "turning off their first method of multi-factor authentication",
      (membership) =>
        failPost({ path: buildMultiFactorAuthenticationResetPath(membership) }),
    ],
    [
      "turning off their second method of multi-factor authentication",
      (membership) =>
        failPost({
          path: buildMultiFactorAuthenticationResetPath(membership),
          occurrence: 2,
        }),
    ],
    ["setting their password", () => failPost({ path: SET_PASSWORD_PATH })],
  ])(
    "should report a failure while %s on a reload",
    async (_step, failRequest) => {
      const membership = await loadAccount();
      await enrollInMultiFactorAuthentication(membership, {
        mfaEnrolled: true,
        mfaMethod: [
          USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP,
          USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL,
        ],
      });
      failRequest(membership);

      await expect(load()).rejects.toThrow(REQUEST_FAILURE.message);
    },
  );
});

describe("loadExampleData with a dependent", () => {
  const loadWithDependent = (
    bundlesToLoad = [exampleBundle, secondBundle],
  ): Promise<void> => load(bundlesToLoad, [dependentBundle]);

  const readMembership = (
    membership: WithId<ProjectMembership>,
  ): Promise<WithId<ProjectMembership>> =>
    medplumClient.readResource(RESOURCE_TYPE.PROJECT_MEMBERSHIP, membership.id);

  const loadAccountWithDependent = async (): Promise<
    WithId<ProjectMembership>
  > => {
    const invite = fakeInvite();
    await loadWithDependent();
    messages = [];
    return (await invite.mock.results[0].value) as WithId<ProjectMembership>;
  };

  it("should load the dependent's records, moved to the load day, right after the account of the patient their contact names, and report it", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    fakeInvite();

    await loadWithDependent();

    expect(
      executeBatch.mock.calls.map(([bundle]) => readPatientName(bundle)),
    ).toEqual([
      { firstName: "Eleanor", lastName: "Walsh" },
      { firstName: "Theo", lastName: "Walsh" },
      { firstName: "Maya", lastName: "Thompson" },
    ]);
    expect(executeBatch.mock.calls[1][0].timestamp).toBe(
      "2026-11-17T00:00:00-06:00",
    );
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      DEPENDENT_LOADED_MESSAGE,
      DEPENDENT_GRANTED_MESSAGE,
      DEPENDENT_APPROVAL_MESSAGE,
      `Loaded ${secondBundle.bundle.entry?.length} example resources for Maya Thompson into project ${project.name}.`,
      `Invited Maya Thompson, maya.thompson@example.com. ${PASSWORD_SET_MESSAGE}`,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should give that account the family access policy, with the dependent as its patient, and give no other account the dependent", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();

    await loadWithDependent();

    const dependent = findPatient(await executeBatch.mock.results[1].value);
    const [eleanorMembership, mayaMembership] = (await Promise.all(
      invite.mock.results.map(({ value }) => value),
    )) as WithId<ProjectMembership>[];
    const grantedMembership = await readMembership(eleanorMembership);
    expect(grantedMembership.accessPolicy).toEqual(
      createReference(portalAccessPolicy),
    );
    expect(grantedMembership.access).toEqual([
      {
        policy: createReference(familyAccessPolicy),
        parameter: [
          {
            name: ACCESS_POLICY_PARAMETER.PATIENT,
            valueReference: createReference(dependent),
          },
        ],
      },
    ]);
    expect((await readMembership(mayaMembership)).access).toBeUndefined();
  });

  it("should record the clinic's approval of that account's access to the dependent, as their parent, as a parent of a minor until they turn eighteen", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    fakeInvite();

    await loadWithDependent();

    const accountPatient = findPatient(
      await executeBatch.mock.results[0].value,
    );
    const dependent = findPatient(await executeBatch.mock.results[1].value);
    const approvals = await medplumClient.searchResources(
      RESOURCE_TYPE.CONSENT,
      { [SEARCH_PARAMETER.PATIENT]: getReferenceString(dependent) },
    );
    expect(approvals).toHaveLength(1);
    expect(() => validateResource(approvals[0])).not.toThrow();
    expect(approvals[0]).toMatchObject({
      status: CONSENT_STATUS.ACTIVE,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
      patient: { reference: getReferenceString(dependent) },
      dateTime: "2026-11-17",
      sourceAttachment: { title: "Parent of a minor" },
      provision: {
        period: {
          start: "2026-11-17",
          end: Temporal.PlainDate.from(dependent.birthDate ?? "")
            .add({ years: 18 })
            .toString(),
        },
        actor: [
          {
            role: { coding: [FAMILY_ROLE.PARENT] },
            reference: { reference: getReferenceString(accountPatient) },
          },
        ],
      },
    });
  });

  it("should record the clinic's approval once, however often it loads", async () => {
    await loadAccountWithDependent();

    await loadWithDependent();

    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(1);
    expect(messages).toContain(DEPENDENT_APPROVAL_MESSAGE);
  });

  it("should update only its own approval when another consent about the dependent names the account, such as a request the clinic approved", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await loadAccountWithDependent();
    const accountPatient = findPatient(
      await executeBatch.mock.results[0].value,
    );
    const dependent = findPatient(await executeBatch.mock.results[1].value);
    await medplumClient.createResource<Consent>({
      resourceType: RESOURCE_TYPE.CONSENT,
      status: CONSENT_STATUS.ACTIVE,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      patient: createReference(dependent),
      provision: {
        actor: [
          {
            role: { coding: [FAMILY_ROLE.PARENT] },
            reference: createReference(accountPatient),
          },
        ],
      },
    });

    await loadWithDependent();

    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(2);
    expect(messages).toContain(DEPENDENT_APPROVAL_MESSAGE);
  });

  it("should give the account the dependent once, however often it loads, and keep restoring its sign-in", async () => {
    const membership = await loadAccountWithDependent();

    await loadWithDependent();

    expect((await readMembership(membership)).access).toHaveLength(1);
    expect(messages).toContain(RESTORED_MESSAGE);
    expect(messages).toContain(DEPENDENT_FOUND_MESSAGE);
  });

  it("should move a dependent the account opened through the portal's own policy to the family policy, which leaves out restricted records", async () => {
    const membership = await loadAccountWithDependent();
    const [familyEntry] = (await readMembership(membership)).access ?? [];
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [{ ...familyEntry, policy: createReference(portalAccessPolicy) }],
    });

    await loadWithDependent();

    expect((await readMembership(membership)).access).toEqual([familyEntry]);
    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });

  it("should give the dependent only if the account is still the version it read, so a change made meanwhile is not overwritten", async () => {
    const membership = await loadAccountWithDependent();
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [],
    });
    const readVersion = (await readMembership(membership)).meta?.versionId;
    const updateResource = vi.spyOn(medplumClient, "updateResource");

    await loadWithDependent();

    const membershipUpdates = updateResource.mock.calls.filter(
      ([resource]) =>
        resource.resourceType === RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    );
    expect(membershipUpdates).toHaveLength(1);
    expect(membershipUpdates[0][1]).toMatchObject({
      headers: { "If-Match": `W/"${readVersion}"` },
    });
  });

  it("should stop, and not report that the account already has access, when the entry naming the dependent has a policy other than the portal's", async () => {
    const membership = await loadAccountWithDependent();
    const grantedMembership = await readMembership(membership);
    const [dependentAccess] = grantedMembership.access ?? [];
    await medplumClient.updateResource({
      ...grantedMembership,
      access: [{ ...dependentAccess, policy: OTHER_POLICY }],
    });

    await expect(loadWithDependent()).rejects.toThrow(
      `Eleanor Walsh's records loaded, but their account has an access policy other than the portal's`,
    );
    expect(messages).not.toContain(DEPENDENT_FOUND_MESSAGE);
    expect((await readMembership(membership)).access).toEqual([
      { ...dependentAccess, policy: OTHER_POLICY },
    ]);
  });

  it("should keep the access entries the account already had when it gives the dependent", async () => {
    const membership = await loadAccountWithDependent();
    const otherDependentAccess: ProjectMembershipAccess = {
      policy: createReference(portalAccessPolicy),
      parameter: [
        {
          name: ACCESS_POLICY_PARAMETER.PATIENT,
          valueReference: {
            reference: `${RESOURCE_TYPE.PATIENT}/another-dependent`,
          },
        },
      ],
    };
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [otherDependentAccess],
    });

    await loadWithDependent();

    const grantedMembership = await readMembership(membership);
    expect(grantedMembership.access?.[0]).toEqual(otherDependentAccess);
    expect(grantedMembership.access).toHaveLength(2);
    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });

  it("should give no access to the dependent, record no approval and load no later patient, when Medplum refuses one of the dependent's records", async () => {
    const executeBatch = medplumClient.executeBatch.bind(medplumClient);
    const failingBatch = vi
      .spyOn(medplumClient, "executeBatch")
      .mockImplementationOnce(executeBatch)
      .mockResolvedValueOnce({
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
        entry: [
          {
            response: {
              status: String(getStatus(REQUEST_FAILURE.outcome)),
              outcome: REQUEST_FAILURE.outcome,
            },
          },
        ],
      });
    const invite = fakeInvite();

    await expect(loadWithDependent()).rejects.toThrow(
      "Loading stopped at Theo Walsh in data/example/dependents/theo-walsh.json: Medplum refused part of the example data: Example failure",
    );
    const membership = (await invite.mock.results[0]
      .value) as WithId<ProjectMembership>;
    expect((await readMembership(membership)).access).toBeUndefined();
    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(0);
    expect(failingBatch).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Partial<Patient>]>([
    ["no contact", { contact: undefined }],
    [
      "two contact emails",
      {
        contact: [
          {
            telecom: [
              {
                system: CONTACT_POINT_SYSTEM.EMAIL,
                value: "eleanor.walsh@example.com",
              },
            ],
          },
          {
            telecom: [
              {
                system: CONTACT_POINT_SYSTEM.EMAIL,
                value: "maya.thompson@example.com",
              },
            ],
          },
        ],
      },
    ],
  ])(
    "should refuse a dependent with %s before loading anything",
    async (_case, changes) => {
      const executeBatch = vi.spyOn(medplumClient, "executeBatch");

      await expect(
        load(
          [exampleBundle],
          [copyWithPatientChanges(dependentBundle, changes)],
        ),
      ).rejects.toThrow(
        "Loading stopped before writing anything, at data/example/dependents/theo-walsh.json: Example patient Theo Walsh needs one email among the contacts of their record",
      );
      expect(executeBatch).not.toHaveBeenCalled();
    },
  );

  it("should refuse a dependent whose contact is no example patient before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(load([secondBundle], [dependentBundle])).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/dependents/theo-walsh.json: their contact's email, eleanor.walsh@example.com, belongs to no example patient",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should find the account by the contact's email whatever its case", async () => {
    fakeInvite();

    await load(
      [exampleBundle],
      [
        copyWithPatientChanges(dependentBundle, {
          contact: [
            {
              telecom: [
                {
                  system: CONTACT_POINT_SYSTEM.EMAIL,
                  value: "Eleanor.Walsh@Example.com",
                },
              ],
            },
          ],
        }),
      ],
    );

    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });
});
