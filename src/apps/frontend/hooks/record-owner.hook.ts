import { getReferenceString, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import constant from "../constants";
import { usePatientContext } from "../contexts";
import {
  formatNameInUse,
  formatRecordDate,
  joinDetails,
  nameAccountOwner,
} from "../utilities";

const ACCOUNT_RECORD_WORDING = {
  aboutHeading: "About you",
  choiceLabel: "My record",
  healthProfileHeading: "Your health profile",
  objectPronoun: "you",
  ownerLabel: "Your record",
  possessivePronoun: "your",
  recordAccess: "Your own record",
  subjectPronoun: "you",
} as const;

const MANAGED_RECORD_WORDING = {
  aboutHeading: "About the patient",
  choiceLabel: "Record you manage",
  healthProfileHeading: "Health profile",
  objectPronoun: "them",
  ownerLabel: "Record you manage",
  possessivePronoun: "their",
  recordAccess: "A record you manage",
  subjectPronoun: "they",
} as const;

const UNNAMED_PATIENT_LABEL = "Unnamed patient";

const nameDependent = (patient: WithId<Patient>): string =>
  formatNameInUse(patient.name ?? []) || UNNAMED_PATIENT_LABEL;

const nameDependentRecord = (
  dependent: WithId<Patient>,
  dependents: WithId<Patient>[],
): string => {
  const name = nameDependent(dependent);
  const hasNamesake = dependents.some(
    (other) => other.id !== dependent.id && nameDependent(other) === name,
  );
  return hasNamesake && dependent.birthDate
    ? joinDetails(name, `Born ${formatRecordDate(dependent.birthDate)}`)
    : name;
};

const compareDependents = (
  first: WithId<Patient>,
  second: WithId<Patient>,
): number =>
  nameDependent(first).localeCompare(nameDependent(second), constant.LOCALE) ||
  (first.birthDate ?? "").localeCompare(second.birthDate ?? "");

const listDependents = (
  accountPatient: WithId<Patient>,
  patients: WithId<Patient>[],
) => patients.filter(({ id }) => id !== accountPatient.id);

const nameRecord = (
  accountPatient: WithId<Patient>,
  patient: WithId<Patient>,
  patients: WithId<Patient>[],
): string =>
  patient.id === accountPatient.id
    ? formatNameInUse(patient.name ?? [])
    : nameDependentRecord(patient, listDependents(accountPatient, patients));

const chooseWording = (
  accountPatient: WithId<Patient>,
  patient: WithId<Patient>,
) =>
  patient.id === accountPatient.id
    ? ACCOUNT_RECORD_WORDING
    : MANAGED_RECORD_WORDING;

const useRecordOwner = () => {
  const { accountPatient, patientListState, selectedPatient } =
    usePatientContext();
  const patients = patientListState.result ?? [];
  const {
    aboutHeading,
    healthProfileHeading,
    objectPronoun,
    ownerLabel,
    possessivePronoun,
    recordAccess,
    subjectPronoun,
  } = chooseWording(accountPatient, selectedPatient);
  const labelRecordChoice = (patient: WithId<Patient>) =>
    joinDetails(
      nameRecord(accountPatient, patient, patients),
      chooseWording(accountPatient, patient).choiceLabel,
    );
  return {
    aboutHeading,
    accountOwner: nameAccountOwner(accountPatient),
    fullName: formatNameInUse(selectedPatient.name ?? []),
    healthProfileHeading,
    isAccountRecord: selectedPatient.id === accountPatient.id,
    listRecordChoices: () =>
      [
        accountPatient,
        ...listDependents(accountPatient, patients).sort(compareDependents),
      ].map((patient) => ({
        id: patient.id,
        label: labelRecordChoice(patient),
      })),
    objectPronoun,
    patientReference: getReferenceString(selectedPatient),
    possessivePronoun,
    recordAccess,
    recordOwner: joinDetails(
      ownerLabel,
      nameRecord(accountPatient, selectedPatient, patients),
    ),
    subjectPronoun,
  };
};

export default useRecordOwner;
