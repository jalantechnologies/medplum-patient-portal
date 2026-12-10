import { KIND } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { ModalBody, ModalButton, ModalFooter } from "baseui/modal";
import { Select } from "baseui/select";
import { ParagraphSmall } from "baseui/typography";
import type { ComponentProps, FC } from "react";

import type { BookableClinician, BookableVisit } from "./bookable-clinician";
import { findChosenOption, readChosenIdentifier } from "./open-time";
import OpenTimeField from "./open-time-field";

interface VisitDetailsStepProperties extends ComponentProps<
  typeof OpenTimeField
> {
  clinician: BookableClinician;
  onCancel: () => void;
  onChooseVisit: (reference: string) => void;
  onContinue: () => void;
  visit: BookableVisit;
}

const VisitDetailsStep: FC<VisitDetailsStepProperties> = ({
  clinician,
  onCancel,
  onChooseVisit,
  onContinue,
  visit,
  ...openTimeField
}) => {
  const visitOptions = clinician.visits.map(({ name, reference }) => ({
    id: reference,
    label: name,
  }));

  return (
    <>
      <ModalBody>
        <FormControl label="Kind of visit" htmlFor="booking-visit">
          <Select
            id="booking-visit"
            aria-label="Kind of visit"
            options={visitOptions}
            value={findChosenOption(visitOptions, visit.reference)}
            clearable={false}
            onChange={({ value }) => onChooseVisit(readChosenIdentifier(value))}
            overrides={{
              ControlContainer: { props: { "data-testid": "booking-visit" } },
            }}
          />
        </FormControl>
        <OpenTimeField {...openTimeField} />
        <ParagraphSmall color="contentSecondary" marginBottom="0">
          Insurance and visit cost are not confirmed. Check your plan, the
          service and the clinician with the clinic.
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          type="button"
          kind={KIND.tertiary}
          onClick={onCancel}
          data-testid="booking-cancel"
        >
          Cancel
        </ModalButton>
        <ModalButton
          type="button"
          onClick={onContinue}
          data-testid="booking-continue"
        >
          Continue
        </ModalButton>
      </ModalFooter>
    </>
  );
};

export default VisitDetailsStep;
