import type { Appointment } from "@medplum/fhirtypes";
import { useMedplumContext } from "@medplum/react-hooks";
import { useCallback, useMemo, type FC, type PropsWithChildren } from "react";

import { BookingContext, usePatientContext } from "../contexts";
import { useAsynchronous, useAsynchronousResultState } from "../hooks";
import { BookingService } from "../services";
import type { Booking, OpenTimeSearch } from "../types";

const OPEN_TIME_DAYS = 14;

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

export const BookingProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const { accountPatient } = usePatientContext();
  const bookingService = useMemo(() => new BookingService(medplum), [medplum]);
  const { load: listBookingDirectory, state: bookingDirectoryState } =
    useAsynchronousResultState(bookingService.listBookingDirectory);
  const { load: loadOpenTimes, state: openTimesState } =
    useAsynchronousResultState(bookingService.findOpenTimes);
  const { asynchronousCallback: sendBooking } = useAsynchronous(
    bookingService.bookAppointment,
  );
  const { asynchronousCallback: searchBookedAppointment } = useAsynchronous(
    bookingService.findBookedAppointment,
  );

  const findOpenTimes = useCallback(
    async (search: OpenTimeSearch) => {
      const start = new Date();
      return loadOpenTimes({
        ...search,
        end: new Date(start.getTime() + OPEN_TIME_DAYS * DAY_IN_MILLISECONDS),
        start,
      });
    },
    [loadOpenTimes],
  );

  const bookAppointment = useCallback(
    async (booking: Booking) => sendBooking({ ...booking, accountPatient }),
    [accountPatient, sendBooking],
  );

  const findBookedAppointment = useCallback(
    async (openTime: Appointment) =>
      searchBookedAppointment({ accountPatient, openTime }),
    [accountPatient, searchBookedAppointment],
  );

  const value = useMemo(
    () => ({
      bookAppointment,
      bookingDirectoryState,
      findBookedAppointment,
      findOpenTimes,
      listBookingDirectory,
      openTimesState,
    }),
    [
      bookAppointment,
      bookingDirectoryState,
      findBookedAppointment,
      findOpenTimes,
      listBookingDirectory,
      openTimesState,
    ],
  );

  return (
    <BookingContext.Provider value={value}>{children}</BookingContext.Provider>
  );
};
