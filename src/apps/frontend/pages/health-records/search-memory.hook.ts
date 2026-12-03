import { useState } from "react";

import type { Nullable, RecordFilter } from "../../types";
import { isSameRecordFilter } from "../../utilities";

interface SearchMemory<Value> {
  recordFilter: Nullable<RecordFilter>;
  value: Value;
}

const useSearchMemory = <Value>(
  recordFilter: Nullable<RecordFilter>,
  initialValue: Value,
): [Value, (value: Value) => void] => {
  const [memory, setMemory] = useState<SearchMemory<Value>>({
    recordFilter,
    value: initialValue,
  });
  const isSameSearch =
    memory.recordFilter === recordFilter ||
    isSameRecordFilter(memory.recordFilter, recordFilter);
  const remember = (value: Value) => setMemory({ recordFilter, value });
  if (!isSameSearch) {
    remember(initialValue);
  }
  return [isSameSearch ? memory.value : initialValue, remember];
};

export default useSearchMemory;
