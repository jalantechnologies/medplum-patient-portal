import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { CarePlanContext, CarePlanListContext } from "../contexts";
import { useAsynchronousResultState, useRecordSearch } from "../hooks";
import { CarePlanService } from "../services";
import type { CarePlanSearch } from "../types";

export const CarePlanProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const carePlanService = useMemo(
    () => new CarePlanService(medplum),
    [medplum],
  );
  const { load: countActiveCarePlans, state: activeCarePlanCountState } =
    useAsynchronousResultState(carePlanService.countActiveCarePlans);
  const { load: listCarePlanPreview, state: carePlanPreviewState } =
    useAsynchronousResultState(carePlanService.listCarePlanPreview);

  const value = useMemo(
    () => ({
      activeCarePlanCountState,
      carePlanPreviewState,
      countActiveCarePlans,
      listCarePlanPreview,
    }),
    [
      activeCarePlanCountState,
      carePlanPreviewState,
      countActiveCarePlans,
      listCarePlanPreview,
    ],
  );

  return (
    <CarePlanContext.Provider value={value}>
      {children}
    </CarePlanContext.Provider>
  );
};

export const CarePlanListProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const carePlanService = useMemo(
    () => new CarePlanService(medplum),
    [medplum],
  );
  const currentCarePlans: CarePlanSearch = useRecordSearch(
    carePlanService.listCurrentCarePlans,
  );
  const pastCarePlans: CarePlanSearch = useRecordSearch(
    carePlanService.listPastCarePlans,
  );

  const value = useMemo(
    () => ({ currentCarePlans, pastCarePlans }),
    [currentCarePlans, pastCarePlans],
  );

  return (
    <CarePlanListContext.Provider value={value}>
      {children}
    </CarePlanListContext.Provider>
  );
};
