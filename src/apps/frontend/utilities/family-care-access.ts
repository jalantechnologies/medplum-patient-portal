import { getReferenceString, type WithId } from "@medplum/core";
import type {
  Coding,
  Consent,
  ConsentProvision,
  Patient,
} from "@medplum/fhirtypes";

import constant from "../constants";
import {
  CODE_SYSTEM,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  RESOURCE_TYPE,
} from "../constants/fhir";

interface AccessDescription {
  covers: string;
  isLimited: boolean;
  leavesOut: string;
}

const RECORD_KIND_BY_RESOURCE_TYPE: Record<string, string> = {
  [RESOURCE_TYPE.ALLERGY_INTOLERANCE]: "allergies",
  [RESOURCE_TYPE.APPOINTMENT]: "appointments",
  [RESOURCE_TYPE.CARE_PLAN]: "care plans",
  [RESOURCE_TYPE.CARE_TEAM]: "care teams",
  [RESOURCE_TYPE.CONDITION]: "conditions",
  [RESOURCE_TYPE.DIAGNOSTIC_REPORT]: "test results",
  [RESOURCE_TYPE.GOAL]: "goals",
  [RESOURCE_TYPE.IMMUNIZATION]: "immunizations",
  [RESOURCE_TYPE.MEDICATION_REQUEST]: "medications",
  [RESOURCE_TYPE.OBSERVATION]: "measurements",
  [RESOURCE_TYPE.PROCEDURE]: "procedures",
  [RESOURCE_TYPE.SERVICE_REQUEST]: "referrals and orders",
};

const listFormat = new Intl.ListFormat(constant.LOCALE, {
  type: "conjunction",
});

const nameRecordKind = ({ code, display, system }: Coding): string =>
  (system === CODE_SYSTEM.RESOURCE_TYPE &&
    code &&
    RECORD_KIND_BY_RESOURCE_TYPE[code]) ||
  display ||
  code ||
  "";

const nameSecurityLabel = ({ code, display }: Coding): string => {
  const label = display || code;
  return label ? `records marked ${label}` : "";
};

const listNamed = (names: string[]): string[] => [
  ...new Set(names.filter(Boolean)),
];

const listLeftOut = (provision: ConsentProvision | undefined): string[] =>
  listNamed(
    (provision?.provision ?? [])
      .filter(({ type }) => type === CONSENT_PROVISION_TYPE.DENY)
      .flatMap((exception) => [
        ...(exception.class ?? []).map(nameRecordKind),
        ...(exception.securityLabel ?? []).map(nameSecurityLabel),
      ]),
  );

const isNewer = (consent: Consent, other: Consent): boolean =>
  Date.parse(consent.dateTime ?? "") > Date.parse(other.dateTime ?? "");

export const findAccessConsent = (
  consents: WithId<Consent>[],
  patient: WithId<Patient>,
): WithId<Consent> | undefined =>
  consents
    .filter(
      (consent) =>
        consent.status === CONSENT_STATUS.ACTIVE &&
        consent.patient?.reference === getReferenceString(patient),
    )
    .reduce<WithId<Consent> | undefined>(
      (newest, consent) =>
        !newest || isNewer(consent, newest) ? consent : newest,
      undefined,
    );

export const describeAccess = (
  consent: Consent | undefined,
): AccessDescription => {
  const covered = listNamed(
    (consent?.provision?.class ?? []).map(nameRecordKind),
  );
  const leftOut = listLeftOut(consent?.provision);
  return {
    covers:
      covered.length > 0
        ? `covers ${listFormat.format(covered)}`
        : "covers their whole record",
    isLimited: covered.length > 0 || leftOut.length > 0,
    leavesOut:
      leftOut.length > 0
        ? `leaves out ${listFormat.format(leftOut)}`
        : "leaves out nothing the clinic has listed",
  };
};
