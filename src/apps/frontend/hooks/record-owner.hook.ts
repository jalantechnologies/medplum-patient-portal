import { getReferenceString, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import { usePatientContext } from "../contexts/patient.context";
import { formatNameInUse, nameAccountOwner } from "../utilities";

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

const describeRecordOwner = (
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

const labelRecordChoice = (
  accountPatient: WithId<Patient> | undefined,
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

const useRecordOwner = () => {
  const { accountPatient, selectedPatient } = usePatientContext();
  return {
    ...describeRecordOwner(accountPatient, selectedPatient),
    accountOwner: nameAccountOwner(accountPatient),
    labelRecordChoice: (patient: WithId<Patient>) =>
      labelRecordChoice(accountPatient, patient),
    patientReference: selectedPatient && getReferenceString(selectedPatient),
  };
};

export default useRecordOwner;
