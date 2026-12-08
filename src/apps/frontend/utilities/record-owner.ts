import { formatGivenName, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import { chooseNameInUse, formatNameInUse } from "./human-name";

const ACCOUNT_RECORD_WORDING = {
  choiceLabel: "My record",
  object: "you",
  ownerLabel: "Your record",
  possessive: "your",
  subject: "you",
} as const;

const MANAGED_RECORD_WORDING = {
  choiceLabel: "Record you manage",
  object: "them",
  ownerLabel: "Record you manage",
  possessive: "their",
  subject: "they",
} as const;

const UNNAMED_PATIENT_LABEL = "Unnamed patient";

const isAccountPatient = (
  accountPatient: WithId<Patient> | undefined,
  patient: WithId<Patient> | undefined,
) => patient?.id === accountPatient?.id;

const joinNameAndLabel = (name: string, label: string) =>
  name ? `${name} · ${label}` : label;

export const describeRecordOwner = (
  accountPatient: WithId<Patient> | undefined,
  selectedPatient: WithId<Patient> | undefined,
) => {
  const fullName = formatNameInUse(selectedPatient?.name ?? []);
  const isAccountRecord = isAccountPatient(accountPatient, selectedPatient);
  const { object, ownerLabel, possessive, subject } = isAccountRecord
    ? ACCOUNT_RECORD_WORDING
    : MANAGED_RECORD_WORDING;
  return {
    fullName,
    isAccountRecord,
    object,
    possessive,
    recordOwner: fullName ? `${ownerLabel} · ${fullName}` : ownerLabel,
    subject,
  };
};

export const labelRecordChoice = (
  accountPatient: WithId<Patient>,
  patient: WithId<Patient>,
): string => {
  const name = formatNameInUse(patient.name ?? []);
  if (isAccountPatient(accountPatient, patient)) {
    return joinNameAndLabel(name, ACCOUNT_RECORD_WORDING.choiceLabel);
  }
  return joinNameAndLabel(
    name || UNNAMED_PATIENT_LABEL,
    MANAGED_RECORD_WORDING.choiceLabel,
  );
};

export const nameAccountOwner = (
  accountPatient: WithId<Patient> | undefined,
) => {
  const names = accountPatient?.name ?? [];
  const nameInUse = chooseNameInUse(names);
  return {
    fullName: formatNameInUse(names),
    givenName: nameInUse ? formatGivenName(nameInUse) : "",
  };
};
