import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { ModalBody } from "baseui/modal";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import BirthDateField from "./birth-date-field";
import type {
  FamilyCareRequestControl,
  FamilyCareRequestInputReferences,
} from "./family-care-request-form.hook";
import PersonNameFields from "./person-name-fields";
import RelationshipField from "./relationship-field";

interface FamilyCareRequestBodyProperties {
  control: FamilyCareRequestControl;
  inputReferences: FamilyCareRequestInputReferences;
  isSendingRequest: boolean;
  requestError: string | undefined;
}

const FamilyCareRequestBody: FC<FamilyCareRequestBodyProperties> = ({
  control,
  inputReferences,
  isSendingRequest,
  requestError,
}) => (
  <ModalBody>
    <ParagraphSmall marginTop="0" data-testid="family-care-explanation">
      Ask the clinic for access to a family member's record: a child's, a
      parent's, a spouse's or partner's, or another adult's.
    </ParagraphSmall>
    <ParagraphSmall data-testid="family-care-authority">
      Access depends on legal authority, state law, the person's age and the
      kind of information. An adult controls permission to their own record. The
      clinic checks your identity and your authority first, and no record opens
      until it approves.
    </ParagraphSmall>
    {requestError ? (
      <Block role="alert" data-testid="family-care-error">
        <Banner
          kind={KIND.negative}
          overrides={{ Root: { props: { "aria-label": "Request error" } } }}
        >
          {requestError}
        </Banner>
      </Block>
    ) : null}
    <RelationshipField
      control={control}
      inputReference={inputReferences.relationship}
      isDisabled={isSendingRequest}
    />
    <PersonNameFields
      control={control}
      inputReferences={inputReferences}
      isDisabled={isSendingRequest}
    />
    <BirthDateField
      control={control}
      inputReference={inputReferences.birthDate}
      isDisabled={isSendingRequest}
    />
  </ModalBody>
);

export default FamilyCareRequestBody;
