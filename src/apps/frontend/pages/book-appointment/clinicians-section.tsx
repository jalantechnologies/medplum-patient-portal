import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import BookingDialog from "./booking-dialog";
import useBookableClinicians from "./bookable-clinicians.hook";
import ClinicianList from "./clinician-list";

const CliniciansSection: FC = () => {
  const {
    chooseClinician,
    chosenClinician,
    clinicians,
    closeDialog,
    hasAnswer,
    hasFailed,
    listHeadingReference,
    retry,
  } = useBookableClinicians();

  return (
    <Block as="section" aria-labelledby="booking-clinicians-heading">
      <HeadingSmall
        ref={listHeadingReference}
        id="booking-clinicians-heading"
        tabIndex={-1}
        as="h2"
        marginTop="0"
        marginBottom="scale600"
      >
        Clinicians
      </HeadingSmall>
      {hasFailed ? (
        <Block role="alert" data-testid="booking-clinicians-error">
          <Banner
            kind={KIND.negative}
            action={{ label: "Try again", onClick: () => void retry() }}
            overrides={{
              Root: { props: { "aria-label": "Clinicians error" } },
            }}
          >
            Could not load the clinicians who take bookings.
          </Banner>
        </Block>
      ) : null}
      {hasAnswer ? (
        <ClinicianList
          clinicians={clinicians}
          onChooseClinician={chooseClinician}
        />
      ) : hasFailed ? null : (
        <ParagraphSmall
          margin="0"
          color="contentSecondary"
          data-testid="booking-clinicians-loading"
        >
          Loading…
        </ParagraphSmall>
      )}
      {chosenClinician ? (
        <BookingDialog
          key={chosenClinician.identifier}
          clinician={chosenClinician}
          onClose={closeDialog}
        />
      ) : null}
    </Block>
  );
};

export default CliniciansSection;
