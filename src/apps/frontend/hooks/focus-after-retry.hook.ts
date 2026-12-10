import { useEffect, useRef, useState } from "react";

const useFocusAfterRetry = <FocusTarget extends HTMLElement>(
  retry: () => Promise<boolean>,
) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const isFocusDue = useRef(false);
  const focusTargetReference = useRef<FocusTarget>(null);

  useEffect(() => {
    if (!isRetrying && isFocusDue.current) {
      isFocusDue.current = false;
      if (document.activeElement === document.body) {
        focusTargetReference.current?.focus();
      }
    }
  }, [isRetrying]);

  const retryWithFocus = async () => {
    if (isRetrying) {
      return;
    }
    setIsRetrying(true);
    isFocusDue.current = await retry();
    setIsRetrying(false);
  };

  return { focusTargetReference, isRetrying, retryWithFocus };
};

export default useFocusAfterRetry;
