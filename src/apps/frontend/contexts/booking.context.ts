import type { Appointment } from "@medplum/fhirtypes";
import { createContext, useContext } from "react";

import type {
  AsynchronousResultState,
  Booking,
  BookingDirectory,
  Nullable,
  OpenTimes,
  OpenTimeSearch,
} from "../types";

type BookingContextType = {
  bookAppointment: (booking: Booking) => Promise<Nullable<Appointment>>;
  bookingDirectoryState: AsynchronousResultState<BookingDirectory>;
  findBookedAppointment: (
    openTime: Appointment,
  ) => Promise<Nullable<Appointment>>;
  findOpenTimes: (search: OpenTimeSearch) => Promise<Nullable<OpenTimes>>;
  listBookingDirectory: () => Promise<Nullable<BookingDirectory>>;
  openTimesState: AsynchronousResultState<OpenTimes>;
};

export const BookingContext = createContext<Nullable<BookingContextType>>(null);

export const useBookingContext = (): BookingContextType => {
  const bookingContext = useContext(BookingContext);
  if (!bookingContext) {
    throw new Error("useBookingContext must be used inside BookingProvider");
  }
  return bookingContext;
};
