import { useEffect } from "react";
import { useLocation } from "react-router";

import { usePatientContext } from "../../contexts";
import { useReader, useRecordOwner } from "../../hooks";

const usePatientOptions = () => {
  const { listPatients, patientListState, selectedPatient } =
    usePatientContext();
  const { listRecordChoices } = useRecordOwner();
  const { pathname } = useLocation();
  const {
    error,
    hasAnswer,
    isLoading,
    result: patients,
  } = useReader(patientListState);

  useEffect(() => {
    void Promise.allSettled([listPatients()]);
  }, [listPatients, pathname]);

  const options = listRecordChoices();

  return {
    hasPatientList: hasAnswer,
    hasPatientListFailed: error !== null,
    isPatientListLoading: isLoading,
    options,
    patients: patients ?? [],
    selectedOption: options.find(({ id }) => id === selectedPatient.id),
  };
};

export default usePatientOptions;
