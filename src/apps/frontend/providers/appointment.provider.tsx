import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { AppointmentContext, AppointmentListContext } from "../contexts";
import { useAsynchronousResult, useRecordSearch } from "../hooks";
import { AppointmentService } from "../services";
import type { AppointmentSearch } from "../types";

export const AppointmentProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const appointmentService = useMemo(
    () => new AppointmentService(medplum),
    [medplum],
  );

  const { error, hasAnswer, isRequesting, load, requestNumber, result } =
    useAsynchronousResult(appointmentService.getNextAppointment);

  const value = useMemo(
    () => ({
      getNextAppointment: load,
      nextAppointmentState: {
        error,
        hasAnswer,
        isRequesting,
        requestNumber,
        result,
      },
    }),
    [error, hasAnswer, isRequesting, load, requestNumber, result],
  );

  return (
    <AppointmentContext.Provider value={value}>
      {children}
    </AppointmentContext.Provider>
  );
};

export const AppointmentListProvider: FC<PropsWithChildren> = ({
  children,
}) => {
  const { medplum } = useMedplumContext();
  const appointmentService = useMemo(
    () => new AppointmentService(medplum),
    [medplum],
  );
  const upcomingAppointments: AppointmentSearch = useRecordSearch(
    appointmentService.listUpcomingAppointments,
  );
  const pastAppointments: AppointmentSearch = useRecordSearch(
    appointmentService.listPastAppointments,
  );

  const value = useMemo(
    () => ({ pastAppointments, upcomingAppointments }),
    [pastAppointments, upcomingAppointments],
  );

  return (
    <AppointmentListContext.Provider value={value}>
      {children}
    </AppointmentListContext.Provider>
  );
};
