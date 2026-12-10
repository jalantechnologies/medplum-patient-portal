import type { ImperativeMethods } from "baseui/select";
import { useEffect, useRef, useState } from "react";

const usePatientListRetry = (listPatients: () => Promise<unknown>) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const isSwitcherFocusDue = useRef(false);
  const switcherControlReference = useRef<ImperativeMethods>(null);

  useEffect(() => {
    if (!isRetrying && isSwitcherFocusDue.current) {
      isSwitcherFocusDue.current = false;
      if (document.activeElement === document.body) {
        switcherControlReference.current?.focus();
      }
    }
  }, [isRetrying]);

  const retryPatientList = async () => {
    setIsRetrying(true);
    await Promise.allSettled([listPatients()]);
    isSwitcherFocusDue.current = true;
    setIsRetrying(false);
  };

  return { isRetrying, retryPatientList, switcherControlReference };
};

export default usePatientListRetry;
