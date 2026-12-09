import { describe, expect, it, onTestFinished, vi } from "vitest";

import { RESOURCE_TYPE } from "../../constants/fhir";
import { ALL_HEALTH_RECORDS_TAB } from "../../constants/routes";
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";
import {
  AsynchronousOperationError,
  type Nullable,
  type RecordListFilter,
  type RecordListTab,
} from "../../types";
import buildAllRecordsTab, { type RecordPlace } from "./all-records";
import type { HealthRecordSummary } from "./health-record-summary";

type HealthRecordTab = RecordListTab<HealthRecordSummary>;
type DatedTitle = [title: string, dateTime: string | undefined];

const allRecordsText = {
  ...ALL_HEALTH_RECORDS_TAB,
  emptyDescription: "No health record information has been shared.",
  emptyTitle: "No records available",
};

const recordListFilter: RecordListFilter = {
  clearRecordFilter: () => {},
  hasRecordFilterFailed: false,
  isFiltered: false,
  recordFilter: { sourceAddresses: [], text: "" },
};

const summarizeTitle = (
  resourceType: string,
  [title, dateTime]: DatedTitle,
): HealthRecordSummary => ({
  author: "",
  date: "",
  dateTime,
  identifier: `${resourceType}/${title}`,
  notes: [],
  reactions: [],
  received: "",
  source: "",
  status: "",
  statusReasons: [],
  title,
  value: "",
  verification: "",
});

const createKindTab = (
  resourceType: string,
  datedTitles: DatedTitle[],
  overrides: Partial<HealthRecordTab> = {},
): HealthRecordTab => ({
  clearRecordFilter: () => {},
  emptyDescription: "",
  emptyTitle: "",
  error: null,
  hasFailed: false,
  hasMoreRecords: false,
  isFiltered: false,
  isLoading: false,
  isRequesting: false,
  key: resourceType,
  listMoreRecords: vi.fn(),
  recordOwnerSubjectPronoun: "you",
  records: datedTitles.map((datedTitle) =>
    summarizeTitle(resourceType, datedTitle),
  ),
  retry: vi.fn(async () => {}),
  title: resourceType,
  ...overrides,
});

const failedTab = (resourceType: string): HealthRecordTab =>
  createKindTab(resourceType, [], {
    error: new AsynchronousOperationError("Failed to fetch"),
    hasFailed: true,
  });

const buildAllRecords = (
  kindTabs: HealthRecordTab[],
  failedKindKeys: string[] = [],
  oldestListedPlace: Nullable<RecordPlace> = null,
) =>
  buildAllRecordsTab({
    failedKindKeys,
    kindTabs,
    oldestListedPlace,
    recordListFilter,
    recordOwnerSubjectPronoun: "you",
    text: allRecordsText,
  });

const buildTab = (kindTabs: HealthRecordTab[], failedKindKeys: string[] = []) =>
  buildAllRecords(kindTabs, failedKindKeys).tab;

const listTitles = (kindTabs: HealthRecordTab[]) =>
  buildTab(kindTabs).records.map(({ title }) => title);

const NativeDate = Date;
const CALENDAR_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

const isImpossibleDay = (text: string) => {
  const match = CALENDAR_DAY_PATTERN.exec(text);
  if (match === null) {
    return false;
  }
  const [year, month, day] = match.slice(1).map(Number);
  return day > new NativeDate(NativeDate.UTC(year, month, 0)).getUTCDate();
};

class SafariDate extends NativeDate {
  constructor(...values: [] | [string | number | Date] | number[]) {
    if (
      values.length === 1 &&
      typeof values[0] === "string" &&
      isImpossibleDay(values[0])
    ) {
      super(Number.NaN);
    } else {
      super(...(values as [number, number]));
    }
  }

  static parse(text: string) {
    return isImpossibleDay(text) ? Number.NaN : NativeDate.parse(text);
  }
}

const readDatesAsSafari = () => {
  vi.stubGlobal("Date", SafariDate);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
};

describe("listing every kind of health record together", () => {
  it("lists every kind's records newest first, comparing moments across time zones, with undated records last", () => {
    showDatesInChicago();

    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [
          ["Eczema", "2026-10-20"],
          ["Old injury", undefined],
        ]),
        createKindTab(RESOURCE_TYPE.OBSERVATION, [
          ["Blood pressure", "2026-10-20T23:30:00-05:00"],
          ["Pulse", "2026-10-19T12:00:00Z"],
        ]),
        createKindTab(RESOURCE_TYPE.IMMUNIZATION, [
          ["Influenza vaccine", "2025-10"],
          ["Tetanus vaccine", undefined],
        ]),
      ]),
    ).toEqual([
      "Blood pressure",
      "Eczema",
      "Pulse",
      "Influenza vaccine",
      "Old injury",
      "Tetanus vaccine",
    ]);
  });

  it("lists a record whose date the browser cannot read, such as a thirteenth month, with the undated records", () => {
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [
          ["Eczema", "2026-10-20"],
          ["Rosacea", "2026-13-01"],
        ]),
        createKindTab(RESOURCE_TYPE.PROCEDURE, [
          ["Skin biopsy", "2024-03-12"],
          ["Mole removal", "not a date"],
        ]),
      ]),
    ).toEqual(["Eczema", "Skin biopsy", "Rosacea", "Mole removal"]);
  });

  it("lists an undated record after one dated before 1970", () => {
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [["Old injury", undefined]]),
        createKindTab(RESOURCE_TYPE.IMMUNIZATION, [
          ["Smallpox vaccine", "1965-04-01"],
        ]),
      ]),
    ).toEqual(["Smallpox vaccine", "Old injury"]);
  });

  it("lists records of the same moment, and undated records, in the order of the tabs and then of each kind's own list", () => {
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
          ["Penicillin", "2024-03-12"],
          ["Latex", undefined],
          ["Dust", undefined],
        ]),
        createKindTab(RESOURCE_TYPE.PROCEDURE, [
          ["Skin biopsy", "2024-03-12"],
          ["Mole removal", undefined],
        ]),
      ]),
    ).toEqual(["Penicillin", "Skin biopsy", "Latex", "Dust", "Mole removal"]);
  });

  it("lists a day, a month or a year before an evening earlier on the patient's own calendar, as their rows show them", () => {
    showDatesInChicago();

    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [
          ["Eczema", "2026-10-20"],
          ["Rosacea", "2026-06"],
          ["Old injury", "2026"],
        ]),
        createKindTab(RESOURCE_TYPE.OBSERVATION, [
          ["October 20 morning", "2026-10-20T14:00:00Z"],
          ["October 19 evening", "2026-10-20T01:00:00Z"],
          ["May 31 evening", "2026-06-01T01:00:00Z"],
          ["December 31 evening", "2026-01-01T02:00:00Z"],
        ]),
      ]),
    ).toEqual([
      "October 20 morning",
      "Eczema",
      "October 19 evening",
      "Rosacea",
      "May 31 evening",
      "Old injury",
      "December 31 evening",
    ]);
  });

  it("holds back an evening while the same kind can still list a day that starts after it on the patient's own calendar", () => {
    showDatesInChicago();
    const october20 = createKindTab(
      RESOURCE_TYPE.CONDITION,
      [
        ["Fever", "2026-10-21T15:00:00Z"],
        ["Cough", "2026-10-20T01:00:00Z"],
      ],
      { hasMoreRecords: true },
    );

    expect(listTitles([october20])).toEqual(["Fever"]);
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [
          ["Fever", "2026-10-21T15:00:00Z"],
          ["Cough", "2026-10-20T01:00:00Z"],
          ["Eczema", "2026-10-20"],
        ]),
      ]),
    ).toEqual(["Fever", "Eczema", "Cough"]);
  });

  it("holds back a day while the same kind can still list a moment later in that day on the patient's own calendar, east of UTC", () => {
    showDatesInTimeZone("Asia/Kolkata");
    const conditions: DatedTitle[] = [
      ["Fever", "2026-10-21T15:00:00Z"],
      ["Eczema", "2026-10-20"],
    ];

    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, conditions, {
          hasMoreRecords: true,
        }),
      ]),
    ).toEqual(["Fever"]);
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [
          ...conditions,
          ["Cough", "2026-10-19T23:00:00Z"],
        ]),
      ]),
    ).toEqual(["Fever", "Cough", "Eczema"]);
  });

  it.each([
    ["Asia/Kolkata", "2026-10-20", "2026-10-20", ["Eczema", "Rosacea"]],
    [
      "America/Chicago",
      "2026-10-20T02:00:00Z",
      "2026-10-20T01:00:00Z",
      ["Eczema"],
    ],
  ])(
    "lists at least the newest record of a kind with more pages, so the patient can always ask for more, in %s",
    (timeZone, newestDateTime, lastDateTime, titles) => {
      showDatesInTimeZone(timeZone);

      expect(
        listTitles([
          createKindTab(
            RESOURCE_TYPE.CONDITION,
            [
              ["Eczema", newestDateTime],
              ["Rosacea", lastDateTime],
            ],
            { hasMoreRecords: true },
          ),
        ]),
      ).toEqual(titles);
    },
  );

  it.each([
    ["a year", "2025", "2025-01-01T01:00:00Z", "2024-12-31T23:00:00Z", false],
    [
      "a month shorter than 31 days",
      "2026-02",
      "2026-02-01T01:00:00Z",
      "2026-01-31T23:00:00Z",
      false,
    ],
    [
      "a date",
      "2026-02-10",
      "2026-02-10T01:00:00Z",
      "2026-02-09T23:00:00Z",
      false,
    ],
    [
      "a date-time in UTC",
      "2026-02-10T12:00:00Z",
      "2026-02-10T13:00:00Z",
      "2026-02-10T11:00:00Z",
      true,
    ],
    [
      "a date-time with an offset",
      "2026-02-10T12:00:00+05:30",
      "2026-02-10T07:30:00Z",
      "2026-02-10T05:30:00Z",
      true,
    ],
  ])(
    "holds back records older than the time Medplum's server sorts by, when a kind with more pages ends on %s",
    (_, lastDateTime, laterDateTime, earlierDateTime, isLastListed) => {
      showDatesInTimeZone("Pacific/Kiritimati");

      expect(
        listTitles([
          createKindTab(
            RESOURCE_TYPE.CONDITION,
            [
              ["Eczema", "2026-12-01T00:00:00Z"],
              ["Rosacea", lastDateTime],
            ],
            { hasMoreRecords: true },
          ),
          createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
            ["Latex", laterDateTime],
            ["Penicillin", earlierDateTime],
          ]),
        ]),
      ).toEqual(
        isLastListed ? ["Eczema", "Latex", "Rosacea"] : ["Eczema", "Latex"],
      );
    },
  );

  it.each([
    [
      "America/Chicago",
      "2026-02-10T15:00:00Z",
      "2026-02-10T11:00:00",
      ["Eczema", "Rosacea"],
      ["Eczema", "Rosacea", "Cold", "Latex"],
    ],
    [
      "Pacific/Kiritimati",
      "2026-02-10T05:00:00Z",
      "2026-02-10T11:00:00Z",
      ["Eczema"],
      ["Eczema", "Cold", "Latex", "Rosacea"],
    ],
  ])(
    "keeps the records listed in place when a kind ends its page on a date-time with no time zone and Show more adds an older one, in %s",
    (timeZone, latexDateTime, coldDateTime, firstTitles, allTitles) => {
      showDatesInTimeZone(timeZone);
      const firstConditions: DatedTitle[] = [
        ["Eczema", "2026-12-01T00:00:00Z"],
        ["Rosacea", "2026-02-10T12:00:00"],
      ];
      const allergies = createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
        ["Latex", latexDateTime],
      ]);

      expect(
        listTitles([
          createKindTab(RESOURCE_TYPE.CONDITION, firstConditions, {
            hasMoreRecords: true,
          }),
          allergies,
        ]),
      ).toEqual(firstTitles);
      expect(
        listTitles([
          createKindTab(RESOURCE_TYPE.CONDITION, [
            ...firstConditions,
            ["Cold", coldDateTime],
          ]),
          allergies,
        ]),
      ).toEqual(allTitles);
    },
  );

  it("holds back records older than the row of the last record of a kind with more pages, even for a date-time Medplum's server refuses, such as one with no seconds", () => {
    showDatesInTimeZone("Pacific/Kiritimati");

    expect(
      listTitles([
        createKindTab(
          RESOURCE_TYPE.CONDITION,
          [
            ["Eczema", "2026-12-01T00:00:00Z"],
            ["Rosacea", "2026-02-10T12:00Z"],
          ],
          { hasMoreRecords: true },
        ),
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
          ["Latex", "2026-02-10T13:00:00Z"],
          ["Penicillin", "2026-02-10T11:00:00Z"],
        ]),
      ]),
    ).toEqual(["Eczema", "Latex", "Rosacea"]);
  });

  it.each(["2025-02-29", "2026-04-31"])(
    "lists the records in Safari when a kind with more pages ends on %s, a day that does not exist, which Medplum stores as written",
    (impossibleDay) => {
      showDatesInChicago();
      readDatesAsSafari();

      expect(
        listTitles([
          createKindTab(
            RESOURCE_TYPE.PROCEDURE,
            [
              ["Skin biopsy", "2026-10-20"],
              ["Patch test", impossibleDay],
            ],
            { hasMoreRecords: true },
          ),
          createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
            ["Latex", "2026-09-01"],
          ]),
        ]),
      ).toEqual(["Skin biopsy", "Latex", "Patch test"]);
    },
  );

  it("holds back a record until no kind with more pages can still list a record before it", () => {
    showDatesInChicago();

    expect(
      listTitles([
        createKindTab(
          RESOURCE_TYPE.CONDITION,
          [
            ["Eczema", "2026-10-20"],
            ["Rosacea", "2026-09-01"],
          ],
          { hasMoreRecords: true },
        ),
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
          ["Latex", "2026-10-01"],
          ["Penicillin", "2024-03-12"],
          ["Dust", undefined],
        ]),
      ]),
    ).toEqual(["Eczema", "Latex", "Rosacea"]);
  });

  it("holds back an undated record while a kind with more pages has not reached its own undated records", () => {
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [["Old injury", undefined]]),
        createKindTab(
          RESOURCE_TYPE.PROCEDURE,
          [["Skin biopsy", "2024-03-12"]],
          {
            hasMoreRecords: true,
          },
        ),
      ]),
    ).toEqual(["Skin biopsy"]);
  });

  it("holds back an undated record of a later tab while an earlier tab with more pages may still list undated records", () => {
    expect(
      listTitles([
        createKindTab(RESOURCE_TYPE.CONDITION, [["Old injury", undefined]], {
          hasMoreRecords: true,
        }),
        createKindTab(RESOURCE_TYPE.PROCEDURE, [["Mole removal", undefined]]),
      ]),
    ).toEqual(["Old injury"]);
  });

  describe("once a kind that could not be read answers with more pages", () => {
    const conditions = createKindTab(RESOURCE_TYPE.CONDITION, [
      ["Eczema", "2026-10-20"],
      ["Old fracture", "2020-01-01"],
    ]);
    const allergies = createKindTab(
      RESOURCE_TYPE.ALLERGY_INTOLERANCE,
      [
        ["Penicillin", "2024-03-12"],
        ["Latex", "2019-06-01"],
      ],
      { hasMoreRecords: true },
    );
    const procedures = createKindTab(RESOURCE_TYPE.PROCEDURE, [
      ["Skin biopsy", "2019-03-12"],
      ["Mole removal", undefined],
    ]);
    const answeredVitalSigns = createKindTab(
      RESOURCE_TYPE.OBSERVATION,
      [
        ["Pulse", "2026-11-03T15:00:00Z"],
        ["Blood pressure", "2026-11-02T15:00:00Z"],
      ],
      { hasMoreRecords: true },
    );

    it("keeps every record already listed, with the kind's own newer ones, and holds back only older ones", () => {
      showDatesInChicago();
      const { oldestListedPlace, tab } = buildAllRecords([
        conditions,
        allergies,
        procedures,
        failedTab(RESOURCE_TYPE.OBSERVATION),
      ]);
      expect(tab.records.map(({ title }) => title)).toEqual([
        "Eczema",
        "Penicillin",
        "Old fracture",
        "Latex",
      ]);

      const answered = buildAllRecords(
        [conditions, allergies, procedures, answeredVitalSigns],
        [RESOURCE_TYPE.OBSERVATION],
        oldestListedPlace,
      );

      expect(answered.tab.records.map(({ title }) => title)).toEqual([
        "Pulse",
        "Blood pressure",
        "Eczema",
        "Penicillin",
        "Old fracture",
        "Latex",
      ]);
      expect(answered.oldestListedPlace).toBe(oldestListedPlace);
    });

    it("keeps an undated record already listed", () => {
      showDatesInChicago();
      const { oldestListedPlace } = buildAllRecords([
        procedures,
        failedTab(RESOURCE_TYPE.OBSERVATION),
      ]);

      expect(
        buildAllRecords(
          [procedures, answeredVitalSigns],
          [RESOURCE_TYPE.OBSERVATION],
          oldestListedPlace,
        ).tab.records.map(({ title }) => title),
      ).toEqual(["Pulse", "Blood pressure", "Skin biopsy", "Mole removal"]);
    });

    it("holds back the older records when none was listed before", () => {
      showDatesInChicago();

      expect(
        buildAllRecords(
          [conditions, procedures, answeredVitalSigns],
          [RESOURCE_TYPE.OBSERVATION],
        ).tab.records.map(({ title }) => title),
      ).toEqual(["Pulse", "Blood pressure"]);
    });

    it("remembers the oldest record listed as more are listed, and keeps it while nothing is listed", () => {
      showDatesInChicago();
      const { oldestListedPlace } = buildAllRecords([conditions]);
      const waitingVitalSigns = createKindTab(RESOURCE_TYPE.OBSERVATION, [], {
        isLoading: true,
      });

      expect(
        buildAllRecords([conditions, waitingVitalSigns], [], oldestListedPlace)
          .oldestListedPlace,
      ).toBe(oldestListedPlace);
      expect(
        buildAllRecords([conditions, procedures], [], oldestListedPlace)
          .oldestListedPlace,
      ).toMatchObject({ kindIndex: 1, position: 1, time: undefined });
    });
  });

  it("asks only the kinds with more pages for their next page when the patient asks for more", () => {
    const conditions = createKindTab(
      RESOURCE_TYPE.CONDITION,
      [["Eczema", "2026-10-20"]],
      { hasMoreRecords: true },
    );
    const allergies = createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
      ["Penicillin", "2024-03-12"],
    ]);

    const allRecords = buildTab([conditions, allergies]);
    allRecords.listMoreRecords();

    expect(allRecords.hasMoreRecords).toBe(true);
    expect(conditions.listMoreRecords).toHaveBeenCalledTimes(1);
    expect(allergies.listMoreRecords).not.toHaveBeenCalled();
  });

  it("lists nothing while any kind is still waiting for its first answer", () => {
    const allRecords = buildTab([
      createKindTab(RESOURCE_TYPE.CONDITION, [["Eczema", "2026-10-20"]]),
      createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [], {
        isLoading: true,
      }),
    ]);

    expect(allRecords.isLoading).toBe(true);
    expect(allRecords.records).toEqual([]);
  });

  it("keeps listing the other kinds while a kind that could not be read is asked again", () => {
    const allRecords = buildTab(
      [
        createKindTab(RESOURCE_TYPE.CONDITION, [["Eczema", "2026-10-20"]]),
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [], {
          isLoading: true,
        }),
      ],
      [RESOURCE_TYPE.ALLERGY_INTOLERANCE],
    );

    expect(allRecords.isLoading).toBe(false);
    expect(allRecords.records.map(({ title }) => title)).toEqual(["Eczema"]);
  });

  it("is loading, not failed, while the only kind that could not be read is asked again and no other kind has a record", () => {
    const allRecords = buildTab(
      [
        createKindTab(RESOURCE_TYPE.CONDITION, []),
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [], {
          isLoading: true,
        }),
      ],
      [RESOURCE_TYPE.ALLERGY_INTOLERANCE],
    );

    expect(allRecords.isLoading).toBe(true);
    expect(allRecords.hasFailed).toBe(false);
  });

  it("lists the other kinds when one kind could not be read, and leaves asking again to that kind's own request", async () => {
    const conditions = createKindTab(RESOURCE_TYPE.CONDITION, [
      ["Eczema", "2026-10-20"],
    ]);
    const allergies = failedTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE);

    const allRecords = buildTab([conditions, allergies]);
    await allRecords.retry();

    expect(allRecords.records.map(({ title }) => title)).toEqual(["Eczema"]);
    expect(allRecords.hasFailed).toBe(false);
    expect(allRecords.error).toBeNull();
    expect(allergies.retry).not.toHaveBeenCalled();
    expect(conditions.retry).not.toHaveBeenCalled();
  });

  it("says it could not load when a kind could not be read and no other kind has a record", () => {
    expect(
      buildTab([
        createKindTab(RESOURCE_TYPE.CONDITION, []),
        failedTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE),
      ]).hasFailed,
    ).toBe(true);
  });

  it("keeps the records shown, and holds back the same ones, when the next page of a kind could not be read", () => {
    showDatesInChicago();

    expect(
      listTitles([
        createKindTab(
          RESOURCE_TYPE.CONDITION,
          [
            ["Eczema", "2026-10-20"],
            ["Rosacea", "2026-09-01"],
          ],
          {
            error: new AsynchronousOperationError("Failed to fetch"),
            hasMoreRecords: true,
          },
        ),
        createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [
          ["Penicillin", "2024-03-12"],
        ]),
      ]),
    ).toEqual(["Eczema", "Rosacea"]);
  });

  it("names the kinds that could not be read, and keeps naming one while it is asked again, only when it lists records", () => {
    const conditions = createKindTab(RESOURCE_TYPE.CONDITION, [
      ["Eczema", "2026-10-20"],
    ]);
    const retriedAllergies = createKindTab(
      RESOURCE_TYPE.ALLERGY_INTOLERANCE,
      [],
      { isLoading: true },
    );
    const procedures = createKindTab(RESOURCE_TYPE.PROCEDURE, [
      ["Skin biopsy", "2024-03-12"],
    ]);

    expect(
      buildAllRecords([
        conditions,
        failedTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE),
        failedTab(RESOURCE_TYPE.IMMUNIZATION),
      ]).unreadKindTitles,
    ).toEqual([RESOURCE_TYPE.ALLERGY_INTOLERANCE, RESOURCE_TYPE.IMMUNIZATION]);
    expect(
      buildAllRecords(
        [conditions, retriedAllergies, procedures],
        [RESOURCE_TYPE.ALLERGY_INTOLERANCE],
      ).unreadKindTitles,
    ).toEqual([RESOURCE_TYPE.ALLERGY_INTOLERANCE]);
    expect(
      buildAllRecords([
        createKindTab(RESOURCE_TYPE.CONDITION, []),
        failedTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE),
      ]).unreadKindTitles,
    ).toEqual([]);
  });

  it("shows more as busy only while a kind with more pages is being read", () => {
    const conditionsWithMore = createKindTab(
      RESOURCE_TYPE.CONDITION,
      [["Eczema", "2026-10-20"]],
      { hasMoreRecords: true },
    );

    expect(
      buildTab(
        [
          conditionsWithMore,
          createKindTab(RESOURCE_TYPE.ALLERGY_INTOLERANCE, [], {
            isLoading: true,
            isRequesting: true,
          }),
        ],
        [RESOURCE_TYPE.ALLERGY_INTOLERANCE],
      ).isRequesting,
    ).toBe(false);
    expect(
      buildTab([{ ...conditionsWithMore, isRequesting: true }]).isRequesting,
    ).toBe(true);
  });
});
