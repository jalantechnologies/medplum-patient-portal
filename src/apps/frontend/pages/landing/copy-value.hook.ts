import { useEffect, useState } from "react";

import type { Nullable } from "../../types";
import { COPIED_STATUS_MILLISECONDS } from "./landing-content";

type CopyStatus = "copied" | "failed";

const useCopyValue = (value: string) => {
  const [copyStatus, setCopyStatus] = useState<Nullable<CopyStatus>>(null);

  useEffect(() => {
    if (copyStatus !== "copied") {
      return;
    }
    const timeout = setTimeout(
      () => setCopyStatus(null),
      COPIED_STATUS_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, [copyStatus]);

  const copyValue = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  return { copyStatus, copyValue };
};

export default useCopyValue;
