import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { HEADING_FOCUS_STATE } from "../../constants/routes";

const isHeadingFocusDue = (state: unknown): boolean =>
  typeof state === "object" &&
  state !== null &&
  "isHeadingFocusDue" in state &&
  state.isHeadingFocusDue === HEADING_FOCUS_STATE.isHeadingFocusDue;

const useHeadingFocus = () => {
  const { state } = useLocation();
  const headingReference = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isHeadingFocusDue(state)) {
      headingReference.current?.focus();
    }
  }, [state]);

  return headingReference;
};

export default useHeadingFocus;
