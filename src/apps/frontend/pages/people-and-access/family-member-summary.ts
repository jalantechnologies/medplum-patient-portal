import type { WithId } from "@medplum/core";
import type { Consent, Patient } from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  CODE_SYSTEM,
  CONSENT_STATUS,
  FAMILY_ROLE,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import type { FamilyAccess } from "../../types";
import {
  describeAccess,
  findAccessConsent,
  findContainedResource,
  formatNameInUse,
  formatRecordDate,
  hasEnded,
  isReferenceToPatient,
  nameCodeableConcept,
} from "../../utilities";

export interface FamilyMemberSummary {
  access: FamilyAccess;
  accessEnd: string;
  basis: string;
  name: string;
  patient: WithId<Patient>;
  relationship: string;
}

export interface FamilyCareRequestSummary {
  identifier: string;
  isDeclined: boolean;
  name: string;
  relationship: string;
  sent: string;
}

const UNNAMED_PERSON = "Unnamed person";

const RELATIONSHIP_BY_ACCOUNT_OWNER_ROLE: Record<string, string> = {
  [FAMILY_ROLE.CHILD.code]: "Your parent",
  [FAMILY_ROLE.PARENT.code]: "Your child",
  [FAMILY_ROLE.SIGNIFICANT_OTHER.code]: "Your spouse or partner",
};

const LISTED_REQUEST_STATUSES: readonly string[] = [
  CONSENT_STATUS.PROPOSED,
  CONSENT_STATUS.REJECTED,
];

const describeRelationship = (
  consent: Consent | undefined,
  accountPatient: WithId<Patient>,
): string => {
  const role = consent?.provision?.actor?.find(({ reference }) =>
    isReferenceToPatient(reference, accountPatient),
  )?.role;
  const roleCode = role?.coding?.find(
    ({ code, system }) =>
      system === CODE_SYSTEM.ROLE_CODE &&
      code &&
      RELATIONSHIP_BY_ACCOUNT_OWNER_ROLE[code],
  )?.code;
  return (
    (roleCode && RELATIONSHIP_BY_ACCOUNT_OWNER_ROLE[roleCode]) ||
    nameCodeableConcept(role) ||
    "Relationship not recorded"
  );
};

const describeBasis = (consent: Consent | undefined): string =>
  consent?.sourceAttachment?.title ||
  consent?.sourceReference?.display ||
  "Not recorded by the clinic";

const describeAccessEnd = (consent: Consent | undefined, now: Date): string => {
  const end = consent?.provision?.period?.end;
  if (!end) {
    return "No end date set";
  }
  return hasEnded(end, now)
    ? `Due for review: access was set to end ${formatRecordDate(end)}`
    : `Ends ${formatRecordDate(end)}`;
};

const compareNames = (
  first: { name: string },
  second: { name: string },
): number => first.name.localeCompare(second.name, constant.LOCALE);

export const summarizeFamilyMembers = (
  accountPatient: WithId<Patient>,
  patients: WithId<Patient>[],
  consents: WithId<Consent>[],
  now: Date,
): FamilyMemberSummary[] =>
  patients
    .filter(({ id }) => id !== accountPatient.id)
    .map((patient) => {
      const consent = findAccessConsent(consents, patient);
      return {
        access: describeAccess(consent),
        accessEnd: describeAccessEnd(consent, now),
        basis: describeBasis(consent),
        name: formatNameInUse(patient.name ?? []) || UNNAMED_PERSON,
        patient,
        relationship: describeRelationship(consent, accountPatient),
      };
    })
    .sort(compareNames);

const namePerson = (consent: Consent): string => {
  const person = findContainedResource(consent, consent.patient);
  const name =
    person?.resourceType === RESOURCE_TYPE.PATIENT
      ? formatNameInUse(person.name ?? [])
      : "";
  return name || consent.patient?.display || UNNAMED_PERSON;
};

export const summarizeRequests = (
  accountPatient: WithId<Patient>,
  consents: WithId<Consent>[],
): FamilyCareRequestSummary[] =>
  consents
    .filter(({ status }) => status && LISTED_REQUEST_STATUSES.includes(status))
    .map((consent) => ({
      identifier: consent.id,
      isDeclined: consent.status === CONSENT_STATUS.REJECTED,
      name: namePerson(consent),
      relationship: describeRelationship(consent, accountPatient),
      sent: consent.dateTime
        ? `Sent ${formatRecordDate(consent.dateTime)}`
        : "",
    }))
    .sort(compareNames);
