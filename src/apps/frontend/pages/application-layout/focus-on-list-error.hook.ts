import { useEffect, useRef, type FocusEvent } from "react";

const useFocusOnListError = (isListErrorShown: boolean) => {
  const hasSwitcherFocus = useRef(false);
  const retryButtonReference = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (
      isListErrorShown &&
      hasSwitcherFocus.current &&
      document.activeElement === document.body
    ) {
      hasSwitcherFocus.current = false;
      retryButtonReference.current?.focus();
    }
  }, [isListErrorShown]);

  const trackSwitcherFocus = () => {
    hasSwitcherFocus.current = true;
  };

  const trackSwitcherBlur = ({
    currentTarget,
    relatedTarget,
  }: FocusEvent<HTMLElement>) => {
    if (relatedTarget) {
      hasSwitcherFocus.current = currentTarget.contains(relatedTarget);
    }
  };

  return { retryButtonReference, trackSwitcherBlur, trackSwitcherFocus };
};

export default useFocusOnListError;
