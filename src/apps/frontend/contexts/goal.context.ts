import { createContext, useContext } from "react";

import type { Nullable, GoalSearch } from "../types";

type GoalContextType = {
  goals: GoalSearch;
};

export const GoalContext = createContext<Nullable<GoalContextType>>(null);

export const useGoalContext = (): GoalContextType => {
  const goalContext = useContext(GoalContext);
  if (!goalContext) {
    throw new Error("useGoalContext must be used inside GoalProvider");
  }
  return goalContext;
};
