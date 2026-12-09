import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import { useRecordAddress } from "../../hooks";

const useRecordChoiceCleanup = () => {
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const { entryState, isAddressForAnotherRecord, removeRecordChoices } =
    useRecordAddress();

  useEffect(() => {
    if (isAddressForAnotherRecord) {
      void navigate(
        {
          hash,
          search: removeRecordChoices(new URLSearchParams(search)).toString(),
        },
        { replace: true, state: entryState },
      );
    }
  }, [
    entryState,
    hash,
    isAddressForAnotherRecord,
    navigate,
    removeRecordChoices,
    search,
  ]);

  return { isAddressForAnotherRecord };
};

export default useRecordChoiceCleanup;
