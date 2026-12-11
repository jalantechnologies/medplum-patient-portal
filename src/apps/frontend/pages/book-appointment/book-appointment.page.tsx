import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import CliniciansSection from "./clinicians-section";

const BookAppointment: FC = () => {
  const { isAccountRecord, recordOwner } = useRecordOwner();

  return (
    <Block data-testid="book-appointment">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="book-appointment-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium as="h1" marginTop="0" marginBottom="scale300">
        Book an appointment
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
      >
        Clinicians who take bookings online, at clinics that allow it.
      </ParagraphSmall>
      {isAccountRecord ? (
        <CliniciansSection />
      ) : (
        <ParagraphSmall margin="0" data-testid="booking-own-record-only">
          Booking is for your own record. Choose your own record in the header
          to book a visit.
        </ParagraphSmall>
      )}
    </Block>
  );
};

export default BookAppointment;
