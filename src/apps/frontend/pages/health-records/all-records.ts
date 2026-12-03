import type {
  RecordListFilter,
  RecordListTab,
  RecordListTabText,
} from "../../types";
import type { HealthRecordSummary } from "./health-record-summary";
import { readLatestTimeListedAfter, readRecordTime } from "./record-time";

type HealthRecordTab = RecordListTab<HealthRecordSummary>;

interface ListedRecord {
  kindIndex: number;
  position: number;
  record: HealthRecordSummary;
  time: number | undefined;
}

interface AllRecords {
  tab: HealthRecordTab;
  unreadKindTitles: string[];
}

interface AllRecordsSource {
  failedKindKeys: string[];
  kindTabs: HealthRecordTab[];
  recordListFilter: RecordListFilter;
  text: RecordListTabText;
}

const compareNewestFirst = (first: ListedRecord, second: ListedRecord) => {
  if (first.time !== second.time) {
    if (first.time === undefined) {
      return 1;
    }
    if (second.time === undefined) {
      return -1;
    }
    return second.time - first.time;
  }
  return first.kindIndex - second.kindIndex || first.position - second.position;
};

const collectKindRecords = (kindTabs: HealthRecordTab[]): ListedRecord[] =>
  kindTabs.flatMap(({ records }, kindIndex) =>
    records.map((record, position) => ({
      kindIndex,
      position,
      record,
      time: readRecordTime(record.dateTime),
    })),
  );

const findNewestTime = (listedRecords: ListedRecord[]): number =>
  Math.max(...listedRecords.flatMap(({ time }) => time ?? []));

const placeNextUnreadRecord = (
  lastListed: ListedRecord,
  kindRecords: ListedRecord[],
): ListedRecord => {
  const { dateTime } = lastListed.record;
  return dateTime === undefined || lastListed.time === undefined
    ? lastListed
    : {
        ...lastListed,
        time: Math.min(
          readLatestTimeListedAfter(dateTime),
          findNewestTime(kindRecords),
        ),
      };
};

const findNextUnreadPlaces = (
  kindTabs: HealthRecordTab[],
  listedRecords: ListedRecord[],
): ListedRecord[] =>
  listedRecords
    .filter(
      ({ kindIndex, position }) =>
        kindTabs[kindIndex].hasMoreRecords &&
        position === kindTabs[kindIndex].records.length - 1,
    )
    .map((lastListed) =>
      placeNextUnreadRecord(
        lastListed,
        listedRecords.filter(
          ({ kindIndex }) => kindIndex === lastListed.kindIndex,
        ),
      ),
    );

const isNoOlderThanAny = (
  listedRecord: ListedRecord,
  nextUnreadPlaces: ListedRecord[],
) =>
  nextUnreadPlaces.every(
    (nextUnread) => compareNewestFirst(listedRecord, nextUnread) <= 0,
  );

const mergeRecordsNoUnreadPageCanPrecede = (
  kindTabs: HealthRecordTab[],
): HealthRecordSummary[] => {
  const listedRecords = collectKindRecords(kindTabs);
  const nextUnreadPlaces = findNextUnreadPlaces(kindTabs, listedRecords);
  return listedRecords
    .filter((listedRecord) => isNoOlderThanAny(listedRecord, nextUnreadPlaces))
    .sort(compareNewestFirst)
    .map(({ record }) => record);
};

const findUnreadKindTitles = (
  kindTabs: HealthRecordTab[],
  failedKindKeys: string[],
  records: HealthRecordSummary[],
): string[] =>
  records.length > 0
    ? kindTabs
        .filter(
          ({ hasFailed, isLoading, key }) =>
            hasFailed || (isLoading && failedKindKeys.includes(key)),
        )
        .map(({ title }) => title)
    : [];

const buildAllRecordsTab = ({
  failedKindKeys,
  kindTabs,
  recordListFilter: { clearRecordFilter, isFiltered },
  text,
}: AllRecordsSource): AllRecords => {
  const isAwaitingFirstAnswer = kindTabs.some(
    ({ isLoading, key }) => isLoading && !failedKindKeys.includes(key),
  );
  const records = isAwaitingFirstAnswer
    ? []
    : mergeRecordsNoUnreadPageCanPrecede(kindTabs);
  const isLoading =
    isAwaitingFirstAnswer ||
    (records.length === 0 && kindTabs.some((kindTab) => kindTab.isLoading));
  const kindTabsWithMore = kindTabs.filter(
    ({ hasMoreRecords }) => hasMoreRecords,
  );
  return {
    tab: {
      ...text,
      clearRecordFilter,
      error: null,
      hasFailed:
        !isLoading &&
        records.length === 0 &&
        kindTabs.some(({ hasFailed }) => hasFailed),
      hasMoreRecords: kindTabsWithMore.length > 0,
      isFiltered,
      isLoading,
      isRequesting: kindTabsWithMore.some(({ isRequesting }) => isRequesting),
      listMoreRecords: () => {
        kindTabsWithMore.forEach(({ listMoreRecords }) => listMoreRecords());
      },
      records,
      retry: () => Promise.resolve(),
    },
    unreadKindTitles: findUnreadKindTitles(kindTabs, failedKindKeys, records),
  };
};

export default buildAllRecordsTab;
