import type { WithId } from "@medplum/core";
import type { Consent, Patient, Reference } from "@medplum/fhirtypes";

import {
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  FAMILY_ACCESS_POLICY,
  REFERENCE_HISTORY_SEGMENT,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
} from "../constants/fhir";
import type { FamilyAccess } from "../types";

const ACCESS_BY_POLICY: ReadonlyMap<string, FamilyAccess> = new Map([
  [
    FAMILY_ACCESS_POLICY.FULL,
    {
      coverage:
        "Covers their whole record, apart from records the clinic marks restricted or very restricted.",
      level: "full",
      status: "Full access",
    },
  ],
  [
    FAMILY_ACCESS_POLICY.LIMITED,
    {
      coverage:
        "Covers their appointments and where their records come from, apart from appointments the clinic marks restricted or very restricted. Leaves out every other kind of record.",
      level: "limited",
      status: "Limited access",
    },
  ],
]);

const UNRECORDED_ACCESS: FamilyAccess = {
  coverage:
    "The clinic has not recorded what this access covers, so a page that shows nothing from their record may be one the access leaves out.",
  level: "unrecorded",
  status: "Access not recorded by the clinic",
};

const removeVersion = (segments: string[]): string[] => {
  const historyIndex = segments.indexOf(REFERENCE_HISTORY_SEGMENT);
  return historyIndex === -1 ? segments : segments.slice(0, historyIndex);
};

export const isReferenceToPatient = (
  reference: Reference | undefined,
  patient: WithId<Patient>,
): boolean => {
  const segments = removeVersion(
    reference?.reference?.split(REFERENCE_SEGMENT_SEPARATOR) ?? [],
  );
  const [resourceType, identifier] = segments.slice(-2);
  return resourceType === RESOURCE_TYPE.PATIENT && identifier === patient.id;
};

export const isActiveApproval = (consent: Consent): boolean =>
  consent.status === CONSENT_STATUS.ACTIVE &&
  consent.provision?.type !== CONSENT_PROVISION_TYPE.DENY;

const isNewer = (consent: Consent, other: Consent): boolean =>
  Date.parse(consent.meta?.lastUpdated ?? "") >
  Date.parse(other.meta?.lastUpdated ?? "");

export const findAccessConsent = (
  consents: WithId<Consent>[],
  patient: WithId<Patient>,
): WithId<Consent> | undefined =>
  consents
    .filter(
      (consent) =>
        isActiveApproval(consent) &&
        isReferenceToPatient(consent.patient, patient),
    )
    .reduce<WithId<Consent> | undefined>(
      (newest, consent) =>
        !newest || isNewer(consent, newest) ? consent : newest,
      undefined,
    );

export const describeAccess = (consent: Consent | undefined): FamilyAccess => {
  const recordedAccess = [
    ...new Set((consent?.policy ?? []).flatMap(({ uri }) => uri ?? [])),
  ].flatMap((uri) => ACCESS_BY_POLICY.get(uri) ?? []);
  return recordedAccess.length === 1 ? recordedAccess[0] : UNRECORDED_ACCESS;
};
