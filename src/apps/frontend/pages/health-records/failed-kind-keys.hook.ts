import type { Nullable, RecordFilter, RecordListTab } from "../../types";
import type { HealthRecordSummary } from "./health-record-summary";
import useSearchMemory from "./search-memory.hook";

const NO_KIND_KEYS: string[] = [];

const useFailedKindKeys = (
  kindTabs: RecordListTab<HealthRecordSummary>[],
  recordFilter: Nullable<RecordFilter>,
): string[] => {
  const [rememberedKeys, rememberKeys] = useSearchMemory(
    recordFilter,
    NO_KIND_KEYS,
  );
  const newlyFailedKeys = kindTabs
    .filter(({ hasFailed, key }) => hasFailed && !rememberedKeys.includes(key))
    .map(({ key }) => key);
  const failedKindKeys = [...rememberedKeys, ...newlyFailedKeys];
  if (newlyFailedKeys.length > 0) {
    rememberKeys(failedKindKeys);
  }
  return failedKindKeys;
};

export default useFailedKindKeys;
