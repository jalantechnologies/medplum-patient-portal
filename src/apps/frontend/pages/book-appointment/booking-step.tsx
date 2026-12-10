import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import { formatRecordDateTime } from "../../utilities";
import BookingConfirmation from "./booking-confirmation";
import type useBookingDialog from "./booking-dialog.hook";
import BookingReviewStep from "./booking-review-step";
import type { BookableClinician } from "./bookable-clinician";
import VisitDetailsStep from "./visit-details-step";

interface BookingStepProperties {
  booking: ReturnType<typeof useBookingDialog>;
  clinician: BookableClinician;
  onClose: () => void;
}

const BookingStep: FC<BookingStepProperties> = ({
  booking,
  clinician,
  onClose,
}) => {
  const { accountOwner } = useRecordOwner();

  if (booking.bookedAppointment) {
    return (
      <BookingConfirmation
        description={`${booking.visit.name} with ${clinician.name}, ${formatRecordDateTime(booking.bookedAppointment.start)}.`}
        onClose={onClose}
      />
    );
  }
  if (booking.step === "review") {
    return (
      <BookingReviewStep
        bookingError={booking.bookingError}
        isBooking={booking.isBooking}
        lines={[
          { title: "Patient", value: accountOwner.fullName },
          { title: "Visit", value: booking.visit.name },
          {
            title: "When",
            value: formatRecordDateTime(booking.openTime?.appointment.start),
          },
          { title: "Clinician", value: clinician.name },
          { title: "Clinic", value: clinician.clinic },
        ].filter(({ value }) => value)}
        onBack={booking.returnToDetails}
        onConfirm={() => void booking.confirmBooking()}
      />
    );
  }
  return (
    <VisitDetailsStep
      clinician={clinician}
      hasOpenTimesFailed={booking.hasOpenTimesFailed}
      onCancel={onClose}
      onChooseOpenTime={booking.chooseOpenTime}
      onChooseVisit={booking.chooseVisit}
      onContinue={booking.reviewBooking}
      onRetryOpenTimes={() =>
        void Promise.allSettled([booking.loadOpenTimes()])
      }
      openTimeDays={booking.openTimeDays}
      openTimeIdentifier={booking.openTimeIdentifier}
      timeError={booking.timeError}
      timeInputReference={booking.timeInputReference}
      visit={booking.visit}
    />
  );
};

export default BookingStep;
