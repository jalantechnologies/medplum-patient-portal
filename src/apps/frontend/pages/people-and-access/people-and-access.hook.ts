import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { useCallback, useEffect, useState } from "react";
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

  const loadAccess = useCallback(async () => {
    await Promise.allSettled([listPatients(), listConsents()]);
  }, [listConsents, listPatients]);

  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  const consents = consentList.result ?? [];
  const hasAnswers = patientList.hasAnswer && consentList.hasAnswer;

  const openRecord = (patient: WithId<Patient>) => {
    selectPatient(patient);
    void navigate(routes.HOME);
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
    loadAccess,
    openRecord,
    openRecordIdentifier: selectedPatient?.id,
    openRequestDialog,
    requests:
      accountPatient && hasAnswers
        ? summarizeRequests(accountPatient, patientList.result ?? [], consents)
        : [],
  };
};

export default usePeopleAndAccess;
