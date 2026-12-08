import { getReferenceString } from "@medplum/core";

import { usePatientContext } from "../contexts/patient.context";
import { describeRecordOwner, nameAccountOwner } from "../utilities";

const useRecordOwner = () => {
  const { accountPatient, selectedPatient } = usePatientContext();
  return {
    ...describeRecordOwner(accountPatient, selectedPatient),
    accountOwner: nameAccountOwner(accountPatient),
    patientReference: selectedPatient && getReferenceString(selectedPatient),
  };
};

export default useRecordOwner;
