import { useMedplumContext } from "@medplum/react-hooks";
import { useCallback, useMemo, type FC, type PropsWithChildren } from "react";

import { FamilyCareContext, usePatientContext } from "../contexts";
import { useAsynchronous, useAsynchronousResultState } from "../hooks";
import { FamilyCareService } from "../services";
import type { FamilyCareRequest } from "../types";

export const FamilyCareProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const { accountPatient } = usePatientContext();
  const familyCareService = useMemo(
    () => new FamilyCareService(medplum),
    [medplum],
  );
  const { load, state: consentListState } = useAsynchronousResultState(
    familyCareService.listConsents,
  );
  const { asynchronousCallback: createRequest, isLoading: isSendingRequest } =
    useAsynchronous(familyCareService.createRequest);

  const listConsents = useCallback(
    async () => (accountPatient ? load({ accountPatient }) : null),
    [accountPatient, load],
  );

  const sendRequest = useCallback(
    async (request: FamilyCareRequest) => {
      if (!accountPatient) {
        throw new Error(
          "Your own record has not loaded yet, so the request was not sent. Try again in a moment.",
        );
      }
      await createRequest({ ...request, accountPatient });
      await Promise.allSettled([listConsents()]);
    },
    [accountPatient, createRequest, listConsents],
  );

  const value = useMemo(
    () => ({ consentListState, isSendingRequest, listConsents, sendRequest }),
    [consentListState, isSendingRequest, listConsents, sendRequest],
  );

  return (
    <FamilyCareContext.Provider value={value}>
      {children}
    </FamilyCareContext.Provider>
  );
};
