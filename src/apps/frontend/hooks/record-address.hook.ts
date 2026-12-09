import { useMemo } from "react";
import { useLocation, useSearchParams } from "react-router";

import { ROUTE_SEARCH_PARAMETER } from "../constants/routes";
import { usePatientContext } from "../contexts/patient.context";

const RECORD_CHOICE_SEARCH_PARAMETERS = [
  ROUTE_SEARCH_PARAMETER.PLAN,
  ROUTE_SEARCH_PARAMETER.SEARCH,
  ROUTE_SEARCH_PARAMETER.SOURCE,
  ROUTE_SEARCH_PARAMETER.VISIT,
];

const readEntryState = (state: unknown): object =>
  typeof state === "object" && state !== null ? state : {};

const readRecordIdentifier = (state: unknown): string | undefined => {
  const entryState = readEntryState(state);
  return "recordIdentifier" in entryState &&
    typeof entryState.recordIdentifier === "string"
    ? entryState.recordIdentifier
    : undefined;
};

const removeRecordChoices = (searchParameters: URLSearchParams) => {
  const remainingParameters = new URLSearchParams(searchParameters);
  for (const name of RECORD_CHOICE_SEARCH_PARAMETERS) {
    remainingParameters.delete(name);
  }
  return remainingParameters;
};

const useRecordAddress = () => {
  const { state } = useLocation();
  const [searchParameters] = useSearchParams();
  const { selectedPatient } = usePatientContext();
  const selectedRecordIdentifier = selectedPatient?.id;
  const addressRecordIdentifier = readRecordIdentifier(state);
  const hasRecordChoices = RECORD_CHOICE_SEARCH_PARAMETERS.some((name) =>
    searchParameters.has(name),
  );
  const entryState = useMemo(
    () => ({
      ...readEntryState(state),
      recordIdentifier: selectedRecordIdentifier,
    }),
    [selectedRecordIdentifier, state],
  );

  return {
    entryState,
    isAddressForAnotherRecord:
      hasRecordChoices &&
      addressRecordIdentifier !== undefined &&
      addressRecordIdentifier !== selectedRecordIdentifier,
    removeRecordChoices,
  };
};

export default useRecordAddress;
