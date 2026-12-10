import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { KIND as BUTTON_KIND } from "baseui/button";
import { ModalBody, ModalButton, ModalFooter } from "baseui/modal";
import { LabelSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

export interface BookingReviewLine {
  title: string;
  value: string;
}

interface BookingReviewStepProperties {
  bookingError: string;
  isBooking: boolean;
  lines: BookingReviewLine[];
  onBack: () => void;
  onConfirm: () => void;
}

interface BookingReviewListProperties {
  lines: BookingReviewLine[];
}

const BookingReviewList: FC<BookingReviewListProperties> = ({ lines }) => (
  <Block
    as="dl"
    display="grid"
    gridTemplateColumns="auto 1fr"
    gridColumnGap="scale800"
    gridRowGap="scale400"
    margin="0"
    data-testid="booking-review"
  >
    {lines.map(({ title, value }) => (
      <Block key={title} display="contents">
        <LabelSmall as="dt" color="contentSecondary">
          {title}
        </LabelSmall>
        <ParagraphSmall as="dd" margin="0">
          {value}
        </ParagraphSmall>
      </Block>
    ))}
  </Block>
);

const BookingReviewStep: FC<BookingReviewStepProperties> = ({
  bookingError,
  isBooking,
  lines,
  onBack,
  onConfirm,
}) => (
  <>
    <ModalBody>
      <BookingReviewList lines={lines} />
      {bookingError ? (
        <Banner
          kind={BANNER_KIND.negative}
          action={{ label: "Try again", onClick: onConfirm }}
          overrides={{
            Root: {
              props: {
                role: "alert",
                "aria-label": "Booking error",
                "data-testid": "booking-error",
              },
            },
          }}
        >
          {bookingError}
        </Banner>
      ) : null}
    </ModalBody>
    <ModalFooter>
      <ModalButton
        type="button"
        kind={BUTTON_KIND.tertiary}
        onClick={onBack}
        disabled={isBooking}
        data-testid="booking-back"
      >
        Back
      </ModalButton>
      <ModalButton
        type="button"
        onClick={onConfirm}
        isLoading={isBooking}
        data-testid="booking-confirm"
      >
        Confirm booking
      </ModalButton>
    </ModalFooter>
  </>
);

export default BookingReviewStep;
