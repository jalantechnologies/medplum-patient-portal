import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { GoalContext } from "../contexts";
import { useRecordSearch } from "../hooks";
import { GoalService } from "../services";
import type { GoalSearch } from "../types";

export const GoalProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const goalService = useMemo(() => new GoalService(medplum), [medplum]);
  const goals: GoalSearch = useRecordSearch(goalService.listGoals);

  const value = useMemo(() => ({ goals }), [goals]);

  return <GoalContext.Provider value={value}>{children}</GoalContext.Provider>;
};
