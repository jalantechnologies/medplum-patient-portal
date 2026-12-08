import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { KIND as BUTTON_KIND } from "baseui/button";
import {
  Modal,
  ModalBody,
  ModalButton,
  ModalFooter,
  ModalHeader,
  ROLE,
  SIZE as MODAL_SIZE,
} from "baseui/modal";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import BirthDateField from "./birth-date-field";
import useFamilyCareRequestForm from "./family-care-request-form.hook";
import PersonNameFields from "./person-name-fields";
import RelationshipField from "./relationship-field";

interface FamilyCareRequestDialogProperties {
  isOpen: boolean;
  onClose: () => void;
  onSent: () => void;
}

const FamilyCareRequestDialog: FC<FamilyCareRequestDialogProperties> = ({
  isOpen,
  onClose,
  onSent,
}) => {
  const {
    control,
    inputReferences,
    isSendingRequest,
    requestError,
    resetRequest,
    submitRequest,
  } = useFamilyCareRequestForm(onSent);

  const closeDialog = () => {
    resetRequest();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeDialog}
      closeable={!isSendingRequest}
      role={ROLE.dialog}
      size={MODAL_SIZE.default}
      overrides={{
        Dialog: {
          props: {
            "aria-label": "Manage family care",
            "data-testid": "family-care-dialog",
          },
        },
      }}
    >
      <form onSubmit={submitRequest} noValidate>
        <ModalHeader>Manage family care</ModalHeader>
        <ModalBody>
          <ParagraphSmall marginTop="0" data-testid="family-care-explanation">
            Ask the clinic for access to a family member's record: a child's, a
            parent's, or a spouse's or partner's.
          </ParagraphSmall>
          <ParagraphSmall data-testid="family-care-authority">
            Access depends on legal authority, state law, the person's age and
            the kind of information. An adult controls permission to their own
            record. The clinic checks your identity and your authority first,
            and no record opens until it approves.
          </ParagraphSmall>
          {requestError ? (
            <Block role="alert" data-testid="family-care-error">
              <Banner
                kind={BANNER_KIND.negative}
                overrides={{
                  Root: { props: { "aria-label": "Request error" } },
                }}
              >
                {requestError}
              </Banner>
            </Block>
          ) : null}
          <RelationshipField
            control={control}
            inputRef={inputReferences.relationship}
            isDisabled={isSendingRequest}
          />
          <PersonNameFields
            control={control}
            inputReferences={inputReferences}
            isDisabled={isSendingRequest}
          />
          <BirthDateField
            control={control}
            inputRef={inputReferences.birthDate}
            isDisabled={isSendingRequest}
          />
        </ModalBody>
        <ModalFooter>
          <ModalButton
            type="button"
            kind={BUTTON_KIND.tertiary}
            onClick={closeDialog}
            disabled={isSendingRequest}
            data-testid="family-care-cancel"
          >
            Cancel
          </ModalButton>
          <ModalButton
            type="submit"
            isLoading={isSendingRequest}
            data-testid="family-care-send"
          >
            Send request
          </ModalButton>
        </ModalFooter>
      </form>
    </Modal>
  );
};

export default FamilyCareRequestDialog;
