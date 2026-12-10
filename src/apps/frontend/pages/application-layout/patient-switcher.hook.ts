import { usePatientContext } from "../../contexts";
import useChoosePatient from "./choose-patient.hook";
import useFocusOnListError from "./focus-on-list-error.hook";
import usePatientListRetry from "./patient-list-retry.hook";
import usePatientOptions from "./patient-options.hook";

const usePatientSwitcher = () => {
  const { listPatients } = usePatientContext();
  const { patients, ...patientOptions } = usePatientOptions();
  const choosePatient = useChoosePatient(patients);
  const { isRetrying, retryPatientList, switcherControlReference } =
    usePatientListRetry(listPatients);
  const { retryButtonReference, trackSwitcherBlur, trackSwitcherFocus } =
    useFocusOnListError(
      !patientOptions.hasPatientList &&
        (patientOptions.hasPatientListFailed || isRetrying),
    );

  return {
    ...patientOptions,
    choosePatient,
    isRetrying,
    retryButtonReference,
    retryPatientList,
    switcherControlReference,
    trackSwitcherBlur,
    trackSwitcherFocus,
  };
};

export default usePatientSwitcher;
