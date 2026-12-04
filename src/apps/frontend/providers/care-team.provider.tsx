import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { CareTeamContext } from "../contexts";
import { useRecordSearch } from "../hooks";
import { CareTeamService } from "../services";
import type { CareTeamSearch } from "../types";

export const CareTeamProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const careTeamService = useMemo(
    () => new CareTeamService(medplum),
    [medplum],
  );
  const careTeams: CareTeamSearch = useRecordSearch(
    careTeamService.listCareTeams,
  );

  const value = useMemo(() => ({ careTeams }), [careTeams]);

  return (
    <CareTeamContext.Provider value={value}>
      {children}
    </CareTeamContext.Provider>
  );
};
