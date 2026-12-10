import { Modal, ModalHeader } from "baseui/modal";
import type { FC } from "react";

import FamilyCareRequestBody from "./family-care-request-body";
import FamilyCareRequestFooter from "./family-care-request-footer";
import useFamilyCareRequestForm from "./family-care-request-form.hook";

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
        <FamilyCareRequestBody
          control={control}
          inputReferences={inputReferences}
          isSendingRequest={isSendingRequest}
          requestError={requestError}
        />
        <FamilyCareRequestFooter
          isSendingRequest={isSendingRequest}
          onCancel={closeDialog}
        />
      </form>
    </Modal>
  );
};

export default FamilyCareRequestDialog;
