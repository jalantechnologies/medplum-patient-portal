import { createContext, useContext } from "react";

import type { Nullable, CareTeamSearch } from "../types";

type CareTeamContextType = {
  careTeams: CareTeamSearch;
};

export const CareTeamContext =
  createContext<Nullable<CareTeamContextType>>(null);

export const useCareTeamContext = (): CareTeamContextType => {
  const careTeamContext = useContext(CareTeamContext);
  if (!careTeamContext) {
    throw new Error("useCareTeamContext must be used inside CareTeamProvider");
  }
  return careTeamContext;
};
