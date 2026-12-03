import { useState } from "react";

import type { Nullable, RecordFilter, RecordListTab } from "../../types";
import { isSameRecordFilter } from "../../utilities";
import type { HealthRecordSummary } from "./health-record-summary";

interface FailedKinds {
  keys: string[];
  recordFilter: Nullable<RecordFilter>;
}

const useFailedKindKeys = (
  kindTabs: RecordListTab<HealthRecordSummary>[],
  recordFilter: Nullable<RecordFilter>,
): string[] => {
  const [failedKinds, setFailedKinds] = useState<FailedKinds>({
    keys: [],
    recordFilter,
  });
  const isSameSearch =
    failedKinds.recordFilter === recordFilter ||
    isSameRecordFilter(failedKinds.recordFilter, recordFilter);
  const rememberedKeys = isSameSearch ? failedKinds.keys : [];
  const newlyFailedKeys = kindTabs
    .filter(({ hasFailed, key }) => hasFailed && !rememberedKeys.includes(key))
    .map(({ key }) => key);
  const failedKindKeys = [...rememberedKeys, ...newlyFailedKeys];
  if (newlyFailedKeys.length > 0 || !isSameSearch) {
    setFailedKinds({ keys: failedKindKeys, recordFilter });
  }
  return failedKindKeys;
};

export default useFailedKindKeys;
