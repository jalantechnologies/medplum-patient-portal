import type { Appointment } from "@medplum/fhirtypes";
import type { ImperativeMethods } from "baseui/select";
import { useCallback, useEffect, useRef, useState } from "react";

import { useBookingContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  Nullable,
  OpenTimes,
  OpenTimeSearch,
} from "../../types";
import type { BookableClinician, BookableVisit } from "./bookable-clinician";
import { groupOpenTimes } from "./open-time";

export type BookingStepName = "booked" | "details" | "review";

const TAKEN_TIME_MESSAGE = "That time was just taken. Choose another time.";

const CHOOSE_TIME_MESSAGE = "Choose a time";

const isSearchFor = (
  search: OpenTimeSearch | null,
  { scheduleReference, serviceReference }: OpenTimeSearch,
) =>
  search?.scheduleReference === scheduleReference &&
  search.serviceReference === serviceReference;

const useOpenTimes = (search: OpenTimeSearch) => {
  const { findOpenTimes, openTimesState } = useBookingContext();
  const { scheduleReference, serviceReference } = search;

  const loadOpenTimes = useCallback(
    () => findOpenTimes({ scheduleReference, serviceReference }),
    [findOpenTimes, scheduleReference, serviceReference],
  );

  useEffect(() => {
    void Promise.allSettled([loadOpenTimes()]);
  }, [loadOpenTimes]);

  const isCurrent =
    !openTimesState.isRequesting && isSearchFor(openTimesState.result, search);
  return {
    hasOpenTimesFailed: openTimesState.error !== null,
    loadOpenTimes,
    openTimeDays: isCurrent
      ? groupOpenTimes(openTimesState.result?.appointments ?? [])
      : null,
  };
};

const useBookingSubmission = (
  visit: BookableVisit,
  openTime: Appointment | undefined,
  onTaken: () => void,
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>,
) => {
  const { bookAppointment, findBookedAppointment } = useBookingContext();
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookedAppointment, setBookedAppointment] =
    useState<Appointment | null>(null);

  const confirmBooking = async () => {
    if (!openTime) {
      return;
    }
    setIsBooking(true);
    setBookingError("");
    try {
      setBookedAppointment(
        await bookAppointment({
          description: visit.name,
          openTime,
          service: visit.service,
        }),
      );
    } catch (error) {
      const [openTimes, booked] = await Promise.allSettled([
        loadOpenTimes(),
        findBookedAppointment(openTime),
      ]);
      if (booked.status === "fulfilled" && booked.value) {
        setBookedAppointment(booked.value);
        return;
      }
      const isStillOpen =
        openTimes.status === "fulfilled" &&
        openTimes.value?.appointments.some(
          ({ start }) => start === openTime.start,
        );
      if (openTimes.status === "fulfilled" && !isStillOpen) {
        onTaken();
      } else {
        setBookingError((error as AsynchronousOperationError).message);
      }
    } finally {
      setIsBooking(false);
    }
  };

  return { bookedAppointment, bookingError, confirmBooking, isBooking };
};

const useBookingChoices = (clinician: BookableClinician) => {
  const [visitReference, setVisitReference] = useState(
    clinician.visits[0]?.reference ?? "",
  );
  const [openTimeIdentifier, setOpenTimeIdentifier] = useState("");
  const [timeError, setTimeError] = useState("");
  const timeInputReference = useRef<ImperativeMethods>(null);
  const visit =
    clinician.visits.find(({ reference }) => reference === visitReference) ??
    clinician.visits[0];

  const chooseVisit = (reference: string) => {
    setVisitReference(reference);
    setOpenTimeIdentifier("");
    setTimeError("");
  };

  const chooseOpenTime = (identifier: string) => {
    setOpenTimeIdentifier(identifier);
    setTimeError("");
  };

  const clearOpenTime = (message: string) => {
    setOpenTimeIdentifier("");
    setTimeError(message);
  };

  const askForTime = () => {
    setTimeError(CHOOSE_TIME_MESSAGE);
    timeInputReference.current?.focus();
  };

  return {
    askForTime,
    chooseOpenTime,
    chooseVisit,
    clearOpenTime,
    openTimeIdentifier,
    timeError,
    timeInputReference,
    visit,
  };
};

const useBookingDialog = (clinician: BookableClinician) => {
  const [step, setStep] = useState<BookingStepName>("details");
  const choices = useBookingChoices(clinician);
  const { askForTime, clearOpenTime, openTimeIdentifier, visit } = choices;
  const { hasOpenTimesFailed, loadOpenTimes, openTimeDays } = useOpenTimes({
    scheduleReference: clinician.scheduleReference,
    serviceReference: visit.reference,
  });
  const openTime = openTimeDays
    ?.flatMap(({ times }) => times)
    .find(({ identifier }) => identifier === openTimeIdentifier);

  const showTimeTaken = () => {
    clearOpenTime(TAKEN_TIME_MESSAGE);
    setStep("details");
  };

  const submission = useBookingSubmission(
    visit,
    openTime?.appointment,
    showTimeTaken,
    loadOpenTimes,
  );

  const reviewBooking = () => {
    if (openTime) {
      setStep("review");
    } else {
      askForTime();
    }
  };

  return {
    ...choices,
    ...submission,
    hasOpenTimesFailed,
    loadOpenTimes,
    openTime,
    openTimeDays,
    returnToDetails: () => setStep("details"),
    reviewBooking,
    step: submission.bookedAppointment ? "booked" : step,
  };
};

export default useBookingDialog;
