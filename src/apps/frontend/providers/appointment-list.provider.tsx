import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { AppointmentListContext } from "../contexts";
import { useRecordSearch } from "../hooks";
import { AppointmentService } from "../services";
import type { AppointmentSearch } from "../types";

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
