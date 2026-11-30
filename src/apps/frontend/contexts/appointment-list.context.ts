import { createContext, useContext } from "react";

import type { AppointmentSearch, Nullable } from "../types";

type AppointmentListContextType = {
  pastAppointments: AppointmentSearch;
  upcomingAppointments: AppointmentSearch;
};

export const AppointmentListContext =
  createContext<Nullable<AppointmentListContextType>>(null);

export const useAppointmentListContext = (): AppointmentListContextType => {
  const appointmentListContext = useContext(AppointmentListContext);
  if (!appointmentListContext) {
    throw new Error(
      "useAppointmentListContext must be used inside AppointmentListProvider",
    );
  }
  return appointmentListContext;
};
