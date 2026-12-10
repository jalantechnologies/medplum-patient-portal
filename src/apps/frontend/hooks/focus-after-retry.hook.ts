import { useEffect, useRef, useState } from "react";

const useFocusAfterRetry = <FocusTarget extends HTMLElement>(
  retry: () => Promise<unknown>,
) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const [hasRetried, setHasRetried] = useState(false);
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
    await retry();
    isFocusDue.current = true;
    setHasRetried(true);
    setIsRetrying(false);
  };

  return { focusTargetReference, hasRetried, isRetrying, retryWithFocus };
};

export default useFocusAfterRetry;
