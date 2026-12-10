import { useState } from "react";

const useRequestDialog = () => {
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [hasSentRequest, setHasSentRequest] = useState(false);

  const openRequestDialog = () => {
    setHasSentRequest(false);
    setIsRequestDialogOpen(true);
  };

  const finishRequest = () => {
    setIsRequestDialogOpen(false);
    setHasSentRequest(true);
  };

  return {
    closeRequestDialog: () => setIsRequestDialogOpen(false),
    finishRequest,
    hasSentRequest,
    isRequestDialogOpen,
    openRequestDialog,
  };
};

export default useRequestDialog;
