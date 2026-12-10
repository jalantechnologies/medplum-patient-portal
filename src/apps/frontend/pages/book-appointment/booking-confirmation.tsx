import { KIND } from "baseui/button";
import { ModalBody, ModalButton, ModalFooter } from "baseui/modal";
import { ParagraphMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";

interface BookingConfirmationProperties {
  description: string;
  onClose: () => void;
}

const BookingConfirmation: FC<BookingConfirmationProperties> = ({
  description,
  onClose,
}) => (
  <>
    <ModalBody>
      <ParagraphMedium marginTop="0" data-testid="booking-booked">
        {description}
      </ParagraphMedium>
      <ParagraphSmall color="contentSecondary" marginBottom="0">
        The clinic has your booking. It shows under Upcoming on Appointments.
      </ParagraphSmall>
    </ModalBody>
    <ModalFooter>
      <ModalButton
        type="button"
        kind={KIND.tertiary}
        onClick={onClose}
        data-testid="booking-close"
      >
        Close
      </ModalButton>
      <ModalButton
        href={routes.APPOINTMENTS}
        overrides={{ BaseButton: { props: { $as: RouterLink } } }}
        data-testid="booking-view-appointments"
      >
        View appointments
      </ModalButton>
    </ModalFooter>
  </>
);

export default BookingConfirmation;
