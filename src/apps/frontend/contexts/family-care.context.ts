import type { WithId } from "@medplum/core";
import type { Consent } from "@medplum/fhirtypes";
import { createContext, useContext } from "react";

import type {
  AsynchronousResultState,
  FamilyCareRequest,
  Nullable,
} from "../types";

type FamilyCareContextType = {
  consentListState: AsynchronousResultState<WithId<Consent>[]>;
  isSendingRequest: boolean;
  listConsents: () => Promise<Nullable<WithId<Consent>[]>>;
  sendRequest: (request: FamilyCareRequest) => Promise<void>;
};

export const FamilyCareContext =
  createContext<Nullable<FamilyCareContextType>>(null);

export const useFamilyCareContext = (): FamilyCareContextType => {
  const familyCareContext = useContext(FamilyCareContext);
  if (!familyCareContext) {
    throw new Error(
      "useFamilyCareContext must be used inside FamilyCareProvider",
    );
  }
  return familyCareContext;
};
