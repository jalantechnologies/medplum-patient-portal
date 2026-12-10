import { Block } from "baseui/block";
import { Button, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import FamilyCareRequestDialog from "./family-care-request-dialog";
import useRequestDialog from "./request-dialog.hook";

const FamilyCareRequestControls: FC = () => {
  const {
    closeRequestDialog,
    finishRequest,
    hasSentRequest,
    isRequestDialogOpen,
    openRequestDialog,
  } = useRequestDialog();

  return (
    <>
      <Block marginTop="scale600">
        <Button
          size={SIZE.compact}
          onClick={openRequestDialog}
          data-testid="manage-family-care"
        >
          Manage family care
        </Button>
      </Block>
      <Block role="status" data-testid="family-care-request-status-message">
        {hasSentRequest ? (
          <ParagraphSmall
            marginBottom="0"
            data-testid="family-care-request-sent-message"
          >
            Your request was sent. The clinic reviews it before any record
            opens.
          </ParagraphSmall>
        ) : null}
      </Block>
      <FamilyCareRequestDialog
        isOpen={isRequestDialogOpen}
        onClose={closeRequestDialog}
        onSent={finishRequest}
      />
    </>
  );
};

export default FamilyCareRequestControls;
