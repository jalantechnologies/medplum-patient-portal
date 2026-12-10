import { useEffect, useState } from "react";

import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useFocusAfterRetry, useReader } from "../../hooks";
import {
  summarizeFamilyMembers,
  summarizeRequests,
} from "./family-member-summary";

const useFamilyMembers = () => {
  const { accountPatient, listPatients, patientListState } =
    usePatientContext();
  const { consentListState, listConsents } = useFamilyCareContext();
  const patientList = useReader(patientListState);
  const consentList = useReader(consentListState);
  const [arrivedAt] = useState(() => new Date());

  useEffect(() => {
    void Promise.allSettled([listConsents()]);
  }, [listConsents]);

  const { focusTargetReference, isRetrying, retryWithFocus } =
    useFocusAfterRetry<HTMLHeadingElement>(() =>
      Promise.allSettled([listPatients(), listConsents()]),
    );

  const hasAnswers = patientList.hasAnswer && consentList.hasAnswer;
  const patients = patientList.result ?? [];
  const consents = consentList.result ?? [];
  const summaryPatient = hasAnswers ? accountPatient : undefined;

  return {
    familyMembers: summaryPatient
      ? summarizeFamilyMembers(summaryPatient, patients, consents, arrivedAt)
      : [],
    familyMembersHeadingReference: focusTargetReference,
    hasAccessFailed:
      patientList.error !== null || consentList.error !== null || isRetrying,
    hasAnswers,
    requests: summaryPatient
      ? summarizeRequests(summaryPatient, patients, consents, arrivedAt)
      : [],
    retryAccess: retryWithFocus,
  };
};

export default useFamilyMembers;
