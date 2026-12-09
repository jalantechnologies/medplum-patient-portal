import type {
  Nullable,
  RecordListFilter,
  RecordListTab,
  RecordListTabText,
} from "../../types";
import type { HealthRecordSummary } from "./health-record-summary";
import { readLatestTimeListedAfter, readRecordTime } from "./record-time";

type HealthRecordTab = RecordListTab<HealthRecordSummary>;

export interface RecordPlace {
  kindIndex: number;
  position: number;
  time: number | undefined;
}

interface ListedRecord extends RecordPlace {
  record: HealthRecordSummary;
}

interface AllRecords {
  oldestListedPlace: Nullable<RecordPlace>;
  tab: HealthRecordTab;
  unreadKindTitles: string[];
}

interface AllRecordsSource {
  failedKindKeys: string[];
  kindTabs: HealthRecordTab[];
  oldestListedPlace: Nullable<RecordPlace>;
  recordListFilter: RecordListFilter;
  recordOwnerSubjectPronoun: string;
  text: RecordListTabText;
}

const compareNewestFirst = (first: RecordPlace, second: RecordPlace) => {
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
): RecordPlace => {
  const { dateTime } = lastListed.record;
  const latestTimeListedAfter =
    dateTime === undefined ? undefined : readLatestTimeListedAfter(dateTime);
  return latestTimeListedAfter === undefined
    ? lastListed
    : {
        ...lastListed,
        time: Math.min(latestTimeListedAfter, findNewestTime(kindRecords)),
      };
};

const findNextUnreadPlaces = (
  kindTabs: HealthRecordTab[],
  listedRecords: ListedRecord[],
): RecordPlace[] =>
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

const isNoOlderThan = (place: RecordPlace, otherPlace: RecordPlace) =>
  compareNewestFirst(place, otherPlace) <= 0;

const mergeListableRecords = (
  kindTabs: HealthRecordTab[],
  oldestListedPlace: Nullable<RecordPlace>,
): ListedRecord[] => {
  const readRecords = collectKindRecords(kindTabs);
  const nextUnreadPlaces = findNextUnreadPlaces(kindTabs, readRecords);
  const isAmongListedRecords = (readRecord: ListedRecord) =>
    oldestListedPlace !== null && isNoOlderThan(readRecord, oldestListedPlace);
  const canNoUnreadPagePrecede = (readRecord: ListedRecord) =>
    nextUnreadPlaces.every((nextUnreadPlace) =>
      isNoOlderThan(readRecord, nextUnreadPlace),
    );
  return readRecords
    .filter(
      (readRecord) =>
        isAmongListedRecords(readRecord) || canNoUnreadPagePrecede(readRecord),
    )
    .sort(compareNewestFirst);
};

const findOldestListedPlace = (
  listedRecords: ListedRecord[],
  oldestListedPlace: Nullable<RecordPlace>,
): Nullable<RecordPlace> => {
  const lastListedPlace = listedRecords.at(-1) ?? null;
  return oldestListedPlace === null ||
    (lastListedPlace !== null &&
      !isNoOlderThan(lastListedPlace, oldestListedPlace))
    ? lastListedPlace
    : oldestListedPlace;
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
  oldestListedPlace,
  recordListFilter: { clearRecordFilter, isFiltered },
  recordOwnerSubjectPronoun,
  text,
}: AllRecordsSource): AllRecords => {
  const isAwaitingFirstAnswer = kindTabs.some(
    ({ isLoading, key }) => isLoading && !failedKindKeys.includes(key),
  );
  const listedRecords = isAwaitingFirstAnswer
    ? []
    : mergeListableRecords(kindTabs, oldestListedPlace);
  const records = listedRecords.map(({ record }) => record);
  const isLoading =
    isAwaitingFirstAnswer ||
    (records.length === 0 && kindTabs.some((kindTab) => kindTab.isLoading));
  const kindTabsWithMore = kindTabs.filter(
    ({ hasMoreRecords }) => hasMoreRecords,
  );
  return {
    oldestListedPlace: findOldestListedPlace(listedRecords, oldestListedPlace),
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
      recordOwnerSubjectPronoun,
      records,
      retry: () => Promise.resolve(),
    },
    unreadKindTitles: findUnreadKindTitles(kindTabs, failedKindKeys, records),
  };
};

export default buildAllRecordsTab;
