import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";

import routes from "../../constants/routes";
import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useReader } from "../../hooks";
import {
  summarizeFamilyMembers,
  summarizeRequests,
} from "./family-member-summary";

const usePeopleAndAccess = () => {
  const {
    accountPatient,
    listPatients,
    patientListState,
    selectedPatient,
    selectPatient,
  } = usePatientContext();
  const { consentListState, listConsents } = useFamilyCareContext();
  const patientList = useReader(patientListState);
  const consentList = useReader(consentListState);
  const navigate = useNavigate();
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [hasSentRequest, setHasSentRequest] = useState(false);
  const [arrivedAt] = useState(() => new Date());
  const familyMembersHeadingReference = useRef<HTMLHeadingElement>(null);

  const loadAccess = useCallback(
    () => Promise.allSettled([listPatients(), listConsents()]),
    [listConsents, listPatients],
  );

  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  const consents = consentList.result ?? [];
  const hasAnswers = patientList.hasAnswer && consentList.hasAnswer;

  const retryAccess = async () => {
    const outcomes = await loadAccess();
    if (outcomes.every(({ status }) => status === "fulfilled")) {
      familyMembersHeadingReference.current?.focus();
    }
  };

  const openRecord = (patient: WithId<Patient>) => {
    void navigate(routes.HOME);
    startTransition(() => selectPatient(patient));
  };

  const openRequestDialog = () => {
    setHasSentRequest(false);
    setIsRequestDialogOpen(true);
  };

  const finishRequest = () => {
    setIsRequestDialogOpen(false);
    setHasSentRequest(true);
  };

  return {
    accessError: patientList.error ?? consentList.error,
    closeRequestDialog: () => setIsRequestDialogOpen(false),
    familyMembers:
      accountPatient && hasAnswers
        ? summarizeFamilyMembers(
            accountPatient,
            patientList.result ?? [],
            consents,
            arrivedAt,
          )
        : [],
    finishRequest,
    hasAnswers,
    hasSentRequest,
    isRequestDialogOpen,
    familyMembersHeadingReference,
    openRecord,
    openRecordIdentifier: selectedPatient?.id,
    openRequestDialog,
    requests:
      accountPatient && hasAnswers
        ? summarizeRequests(accountPatient, patientList.result ?? [], consents)
        : [],
    retryAccess,
  };
};

export default usePeopleAndAccess;
