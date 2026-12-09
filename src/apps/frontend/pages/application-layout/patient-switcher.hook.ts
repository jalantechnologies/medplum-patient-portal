import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import type { ImperativeMethods } from "baseui/select";
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
} from "react";
import { useSearchParams } from "react-router";

import constant from "../../constants";
import { ROUTE_SEARCH_PARAMETER } from "../../constants/routes";
import { usePatientContext } from "../../contexts";
import { useReader, useRecordOwner } from "../../hooks";

const RECORD_CHOICE_SEARCH_PARAMETERS = [
  ROUTE_SEARCH_PARAMETER.PLAN,
  ROUTE_SEARCH_PARAMETER.SEARCH,
  ROUTE_SEARCH_PARAMETER.SOURCE,
  ROUTE_SEARCH_PARAMETER.VISIT,
];

const removeRecordChoices = (searchParameters: URLSearchParams) => {
  const remainingParameters = new URLSearchParams(searchParameters);
  for (const name of RECORD_CHOICE_SEARCH_PARAMETERS) {
    remainingParameters.delete(name);
  }
  return remainingParameters;
};

interface PatientOption {
  id: string;
  label: string;
}

const toOption = (
  labelRecordChoice: (patient: WithId<Patient>) => string,
  patient: WithId<Patient>,
): PatientOption => ({
  id: patient.id,
  label: labelRecordChoice(patient),
});

const compareLabels = (first: PatientOption, second: PatientOption): number =>
  first.label.localeCompare(second.label, constant.LOCALE);

const listDependentOptions = (
  patients: WithId<Patient>[],
  accountPatient: WithId<Patient>,
  labelRecordChoice: (patient: WithId<Patient>) => string,
): PatientOption[] =>
  patients
    .filter(({ id }) => id !== accountPatient.id)
    .map((patient) => toOption(labelRecordChoice, patient))
    .sort(compareLabels);

const usePatientListRetry = (listPatients: () => Promise<unknown>) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const isSwitcherFocusDue = useRef(false);
  const switcherControlRef = useRef<ImperativeMethods>(null);

  useEffect(() => {
    if (!isRetrying && isSwitcherFocusDue.current) {
      isSwitcherFocusDue.current = false;
      switcherControlRef.current?.focus();
    }
  }, [isRetrying]);

  const retryPatientList = async () => {
    setIsRetrying(true);
    const [outcome] = await Promise.allSettled([listPatients()]);
    isSwitcherFocusDue.current = outcome.status === "fulfilled";
    setIsRetrying(false);
  };

  return { isRetrying, retryPatientList, switcherControlRef };
};

const useFocusOnListError = (isListErrorShown: boolean) => {
  const hasSwitcherFocus = useRef(false);
  const retryButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (
      isListErrorShown &&
      hasSwitcherFocus.current &&
      document.activeElement === document.body
    ) {
      hasSwitcherFocus.current = false;
      retryButtonRef.current?.focus();
    }
  }, [isListErrorShown]);

  const trackSwitcherFocus = () => {
    hasSwitcherFocus.current = true;
  };

  const trackSwitcherBlur = ({
    currentTarget,
    relatedTarget,
  }: FocusEvent<HTMLElement>) => {
    if (relatedTarget) {
      hasSwitcherFocus.current = currentTarget.contains(relatedTarget);
    }
  };

  return { retryButtonRef, trackSwitcherBlur, trackSwitcherFocus };
};

const usePatientSwitcher = () => {
  const {
    accountPatient,
    listPatients,
    patientListState,
    selectPatient,
    selectedPatient,
  } = usePatientContext();
  const { labelRecordChoice } = useRecordOwner();
  const [, setSearchParameters] = useSearchParams();
  const { error, isLoading, result: patients } = useReader(patientListState);

  const loadPatients = useCallback(async () => {
    await Promise.allSettled([listPatients()]);
  }, [listPatients]);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  const { isRetrying, retryPatientList, switcherControlRef } =
    usePatientListRetry(listPatients);
  const hasPatientListFailed = error !== null;
  const { retryButtonRef, trackSwitcherBlur, trackSwitcherFocus } =
    useFocusOnListError(hasPatientListFailed || isRetrying);

  const options = accountPatient
    ? [
        toOption(labelRecordChoice, accountPatient),
        ...listDependentOptions(
          patients ?? [],
          accountPatient,
          labelRecordChoice,
        ),
      ]
    : [];

  const choosePatient = (identifier: string) => {
    const chosenPatient = [accountPatient, ...(patients ?? [])].find(
      (patient) => patient?.id === identifier,
    );
    if (chosenPatient && chosenPatient.id !== selectedPatient?.id) {
      setSearchParameters(removeRecordChoices, { replace: true });
      startTransition(() => selectPatient(chosenPatient));
    }
  };

  return {
    choosePatient,
    isRetrying,
    options,
    retryButtonRef,
    retryPatientList,
    switcherControlRef,
    trackSwitcherBlur,
    trackSwitcherFocus,
    hasPatientListFailed,
    isPatientListLoading: isLoading,
    selectedOption: options.find(({ id }) => id === selectedPatient?.id),
  };
};

export default usePatientSwitcher;
