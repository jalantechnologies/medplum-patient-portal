import { Block } from "baseui/block";
import { Modal, ModalHeader } from "baseui/modal";
import { ParagraphSmall } from "baseui/typography";
import { useEffect, type FC } from "react";

import { joinDetails } from "../../utilities";
import useBookingDialog, { type BookingStepName } from "./booking-dialog.hook";
import BookingStep from "./booking-step";
import type { BookableClinician } from "./bookable-clinician";

interface BookingDialogProperties {
  clinician: BookableClinician;
  onClose: () => void;
}

const STEP_TITLE: Record<BookingStepName, string> = {
  booked: "Visit booked",
  details: "Visit details",
  review: "Review your booking",
};

const STEP_NUMBER: Record<BookingStepName, string> = {
  booked: "",
  details: "Step 1 of 2",
  review: "Step 2 of 2",
};

const focusTitle = (title: HTMLSpanElement | null) => title?.focus();

const BookingDialog: FC<BookingDialogProperties> = ({ clinician, onClose }) => {
  const booking = useBookingDialog(clinician);
  const { step, timeError, timeInputReference } = booking;

  useEffect(() => {
    if (step === "details" && timeError) {
      timeInputReference.current?.focus();
    }
  }, [step, timeError, timeInputReference]);

  return (
    <Modal
      isOpen
      autoFocus={false}
      onClose={onClose}
      closeable={!booking.isBooking}
      overrides={{
        Dialog: {
          props: {
            "aria-label": "Book a visit",
            "data-testid": "booking-dialog",
          },
        },
      }}
    >
      <ModalHeader>
        <Block
          key={step}
          as="span"
          ref={focusTitle}
          tabIndex={-1}
          data-testid="booking-title"
        >
          {STEP_TITLE[booking.step]}
        </Block>
      </ModalHeader>
      <ParagraphSmall
        marginTop="0"
        marginLeft="scale800"
        marginRight="scale800"
        color="contentSecondary"
        data-testid="booking-byline"
      >
        {joinDetails(
          STEP_NUMBER[booking.step],
          clinician.name,
          clinician.clinic,
        )}
      </ParagraphSmall>
      <BookingStep booking={booking} clinician={clinician} onClose={onClose} />
    </Modal>
  );
};

export default BookingDialog;
