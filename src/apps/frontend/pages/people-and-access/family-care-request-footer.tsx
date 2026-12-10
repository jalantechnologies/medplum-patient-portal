import { KIND } from "baseui/button";
import { ModalButton, ModalFooter } from "baseui/modal";
import type { FC } from "react";

interface FamilyCareRequestFooterProperties {
  isSendingRequest: boolean;
  onCancel: () => void;
}

const FamilyCareRequestFooter: FC<FamilyCareRequestFooterProperties> = ({
  isSendingRequest,
  onCancel,
}) => (
  <ModalFooter>
    <ModalButton
      type="button"
      kind={KIND.tertiary}
      onClick={onCancel}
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
);

export default FamilyCareRequestFooter;
