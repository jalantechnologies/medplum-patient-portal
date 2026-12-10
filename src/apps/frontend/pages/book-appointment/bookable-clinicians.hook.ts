import { useEffect, useState } from "react";

import { useBookingContext } from "../../contexts";
import { useFocusAfterRetry, useReader } from "../../hooks";
import {
  summarizeBookableClinicians,
  type BookableClinician,
} from "./bookable-clinician";

const useBookableClinicians = () => {
  const { bookingDirectoryState, listBookingDirectory } = useBookingContext();
  const { error, hasAnswer, result } = useReader(bookingDirectoryState);
  const [chosenClinician, setChosenClinician] =
    useState<BookableClinician | null>(null);

  useEffect(() => {
    void Promise.allSettled([listBookingDirectory()]);
  }, [listBookingDirectory]);

  const { focusTargetReference, isRetrying, retryWithFocus } =
    useFocusAfterRetry<HTMLHeadingElement>(() =>
      Promise.allSettled([listBookingDirectory()]),
    );

  return {
    chooseClinician: setChosenClinician,
    chosenClinician,
    clinicians: result ? summarizeBookableClinicians(result) : [],
    closeDialog: () => setChosenClinician(null),
    hasAnswer,
    hasFailed: error !== null || isRetrying,
    listHeadingReference: focusTargetReference,
    retry: retryWithFocus,
  };
};

export default useBookableClinicians;
