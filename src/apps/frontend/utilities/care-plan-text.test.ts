import { createReference, type WithId } from "@medplum/core";
import type { CarePlan } from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  CARE_PLAN_ACTIVITY_STATUS,
  CARE_PLAN_INTENT,
  CARE_PLAN_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  HUMAN_NAME_USE,
  RESOURCE_TYPE,
  TIMING_PERIOD_UNIT,
} from "../constants/fhir";
import {
  doctor,
  mapleDental,
  oakDermatology,
  RECEIVED_AT,
} from "../test-medplum";
import { showDatesInChicago } from "../test-time-zone";
import { RecordSourceNames } from "../types";
import { summarizeCarePlan } from "./care-plan-text";

const oakSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
]);

const summarize = (overrides: Partial<CarePlan>) =>
  summarizeCarePlan(
    {
      resourceType: RESOURCE_TYPE.CARE_PLAN,
      id: "eczema-care",
      status: CARE_PLAN_STATUS.ACTIVE,
      intent: CARE_PLAN_INTENT.PLAN,
      subject: createReference(HomerSimpson),
      ...overrides,
    } satisfies WithId<CarePlan>,
    oakSourceNames,
  );

describe("summarizeCarePlan", () => {
  it("names the plan, its clinic, its dates, when it was recorded, its author, its status, its own words and when it was received", () => {
    showDatesInChicago();

    expect(
      summarize({
        title: "Eczema care",
        description: "Moisturize twice a day.",
        period: { start: "2026-10-20" },
        created: "2026-10-19T03:00:00Z",
        author: doctor,
        meta: { source: oakDermatology.address, lastUpdated: RECEIVED_AT },
      }),
    ).toEqual({
      author: "Dr. Mira Synthetic",
      date: "October 20, 2026",
      description: "Moisturize twice a day.",
      hasLinkedSteps: false,
      identifier: "eczema-care",
      isCurrent: true,
      nextSteps: [],
      notes: [],
      period: "From October 20, 2026",
      received: "October 28, 2026",
      recorded: "October 18, 2026",
      source: oakDermatology.name,
      status: "Ongoing in source",
      title: "Eczema care",
    });
  });

  it.each<[string, Partial<CarePlan>, string]>([
    [
      "by the name on its reference",
      {
        author: { reference: `${RESOURCE_TYPE.PRACTITIONER}/mira`, ...doctor },
      },
      "Dr. Mira Synthetic",
    ],
    [
      "by its kind and name, when it has no reference",
      { author: { type: RESOURCE_TYPE.PRACTITIONER, ...doctor } },
      "Dr. Mira Synthetic",
    ],
    [
      "by the name of a clinician kept inside the plan",
      {
        contained: [
          {
            resourceType: RESOURCE_TYPE.PRACTITIONER,
            id: "mira",
            name: [{ prefix: ["Dr."], given: ["Mira"], family: "Synthetic" }],
          },
        ],
        author: { reference: `${CONTAINED_REFERENCE_PREFIX}mira` },
      },
      "Dr. Mira Synthetic",
    ],
    [
      "by the name in use of a clinician kept inside the plan, not a name no longer in use listed first",
      {
        contained: [
          {
            resourceType: RESOURCE_TYPE.PRACTITIONER,
            id: "mira",
            name: [
              { use: HUMAN_NAME_USE.OLD, given: ["Mira"], family: "Former" },
              {
                use: HUMAN_NAME_USE.OFFICIAL,
                prefix: ["Dr."],
                given: ["Mira"],
                family: "Synthetic",
              },
            ],
          },
        ],
        author: { reference: `${CONTAINED_REFERENCE_PREFIX}mira` },
      },
      "Dr. Mira Synthetic",
    ],
    [
      "by the name of an organization kept inside the plan",
      {
        contained: [
          {
            resourceType: RESOURCE_TYPE.ORGANIZATION,
            id: "oak",
            name: "Oak Synthetic Dermatology",
          },
        ],
        author: { reference: `${CONTAINED_REFERENCE_PREFIX}oak` },
      },
      "Oak Synthetic Dermatology",
    ],
    [
      "by nothing, when it points inside the plan to a record the plan does not keep",
      { author: { reference: `${CONTAINED_REFERENCE_PREFIX}missing` } },
      "",
    ],
    [
      "by nothing, when only a reference names it, since Medplum cannot send a plan's author with it",
      { author: { reference: `${RESOURCE_TYPE.PRACTITIONER}/mira` } },
      "",
    ],
  ])("names a plan's author %s", (_, overrides, author) => {
    expect(summarize(overrides).author).toBe(author);
  });

  it.each([
    [
      "from its start to its end",
      { start: "2025-04-01", end: "2025-04-08" },
      "April 1, 2025 - April 8, 2025",
    ],
    [
      "until its end, when it has no start",
      { end: "2025-04-08" },
      "Until April 8, 2025",
    ],
    ["by nothing, when it has neither", {}, ""],
  ])("gives the dates a plan applies %s", (_, period, words) => {
    expect(summarize({ period }).period).toBe(words);
  });

  it("gives no dates and no recorded date to a plan with no period and no date it was created", () => {
    const { period, recorded } = summarize({});

    expect(period).toBe("");
    expect(recorded).toBe("");
  });

  it("names a plan with no title by its first category that has a name, else as a care plan", () => {
    expect(
      summarize({
        category: [
          { coding: [{ code: "736285004" }] },
          { text: "Weight management" },
        ],
      }).title,
    ).toBe("Weight management");
    expect(summarize({}).title).toBe("Care plan");
  });

  it("dates a plan by its start, else its end, as Medplum sorts plans, and not by when it was created", () => {
    expect(summarize({ period: { end: "2025-04-08" } }).date).toBe(
      "April 8, 2025",
    );
    expect(summarize({ created: "2024-03" }).date).toBe("");
    expect(summarize({}).date).toBe("");
  });

  it("names no clinic for a plan from a source the patient's list does not name, or with no source", () => {
    expect(summarize({ meta: { source: mapleDental.address } }).source).toBe(
      "",
    );
    expect(summarize({}).source).toBe("");
  });

  it.each([
    [CARE_PLAN_STATUS.ACTIVE, "Ongoing in source", true],
    [CARE_PLAN_STATUS.ON_HOLD, "On hold", true],
    [CARE_PLAN_STATUS.COMPLETED, "Completed", false],
    [CARE_PLAN_STATUS.REVOKED, "Stopped early", false],
    [CARE_PLAN_STATUS.UNKNOWN, "Status unknown", false],
    [CARE_PLAN_STATUS.DRAFT, "Draft", false],
  ])(
    "words the status %s as %s, and says whether the plan is current",
    (status, words, isCurrent) => {
      expect(summarize({ status })).toEqual(
        expect.objectContaining({ isCurrent, status: words }),
      );
    },
  );

  it("never words a plan stopped early as completed", () => {
    expect(summarize({ status: CARE_PLAN_STATUS.REVOKED }).status).not.toMatch(
      /complete/i,
    );
  });

  it("lists each planned activity by its own words, else its code's first name, else a plain word, with its scheduled date", () => {
    showDatesInChicago();

    expect(
      summarize({
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Follow-up review",
              scheduledPeriod: { start: "2026-11-03" },
            },
          },
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.IN_PROGRESS,
              code: {
                coding: [
                  { code: "1" },
                  { display: "Apply moisturizer" },
                  { display: "Moisturizer" },
                ],
              },
              scheduledString: "Twice a day",
            },
          },
          { detail: { status: CARE_PLAN_ACTIVITY_STATUS.NOT_STARTED } },
        ],
      }).nextSteps,
    ).toEqual([
      "Follow-up review · November 3, 2026",
      "Apply moisturizer · Twice a day",
      "Planned activity",
    ]);
  });

  it("lists no next step for an activity described only by a reference to another record, which keeps that step's progress, and says the plan links steps", () => {
    expect(
      summarize({
        activity: [
          {
            reference: {
              reference: `${RESOURCE_TYPE.APPOINTMENT}/synthetic`,
              display: "Patch test appointment",
            },
          },
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Follow-up review",
            },
          },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        hasLinkedSteps: true,
        nextSteps: ["Follow-up review"],
      }),
    );
  });

  it("links no steps for a plan whose activities are all described in the plan", () => {
    expect(
      summarize({
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Follow-up review",
            },
          },
        ],
      }).hasLinkedSteps,
    ).toBe(false);
  });

  it("dates a planned activity scheduled at moments on the patient's own calendar, each day once, after how often it repeats", () => {
    showDatesInChicago();

    expect(
      summarize({
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Follow-up review",
              scheduledTiming: {
                event: [
                  "2026-11-03T15:00:00Z",
                  "2026-11-04T03:00:00Z",
                  "2026-11-10",
                ],
              },
            },
          },
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.IN_PROGRESS,
              description: "Apply moisturizer",
              scheduledTiming: {
                event: ["2026-11-03"],
                repeat: {
                  frequency: 2,
                  period: 1,
                  periodUnit: TIMING_PERIOD_UNIT.DAY,
                },
              },
            },
          },
        ],
      }).nextSteps,
    ).toEqual([
      "Follow-up review · November 3, 2026 · November 10, 2026",
      "Apply moisturizer · 2 times per day · November 3, 2026",
    ]);
  });

  it("gives a plan the notes its clinic wrote, with who wrote each and when", () => {
    showDatesInChicago();

    expect(
      summarize({
        note: [
          {
            text: "Eat less salt.",
            authorString: "Dr. Mira Synthetic",
            time: "2026-10-21T03:00:00Z",
          },
          { text: "Walk daily." },
        ],
      }).notes,
    ).toEqual([
      {
        author: "Dr. Mira Synthetic",
        date: "October 20, 2026",
        text: "Eat less salt.",
      },
      { author: "", date: "", text: "Walk daily." },
    ]);
  });

  it("gives a plan that has ended no next steps, though some were never finished", () => {
    expect(
      [CARE_PLAN_STATUS.REVOKED, CARE_PLAN_STATUS.COMPLETED].map(
        (status) =>
          summarize({
            status,
            activity: [
              {
                detail: {
                  status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
                  description: "Follow-up review",
                },
              },
            ],
          }).nextSteps,
      ),
    ).toEqual([[], []]);
  });

  it("dates a plan that starts at a moment in another time zone on the patient's own calendar day", () => {
    showDatesInChicago();

    expect(summarize({ period: { start: "2026-10-21T03:00:00Z" } }).date).toBe(
      "October 20, 2026",
    );
  });

  it.each([
    CARE_PLAN_ACTIVITY_STATUS.COMPLETED,
    CARE_PLAN_ACTIVITY_STATUS.STOPPED,
    CARE_PLAN_ACTIVITY_STATUS.CANCELLED,
    CARE_PLAN_ACTIVITY_STATUS.ENTERED_IN_ERROR,
  ])(
    "leaves out a planned activity that is %s, which is no next step",
    (status) => {
      expect(
        summarize({
          activity: [
            { detail: { status, description: "Initial assessment" } },
            {
              detail: {
                status: CARE_PLAN_ACTIVITY_STATUS.ON_HOLD,
                description: "Patch test",
              },
            },
          ],
        }).nextSteps,
      ).toEqual(["Patch test"]);
    },
  );

  it("words a planned activity the patient must not do as one not to do, never as a step to take", () => {
    expect(
      summarize({
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Hot showers",
              doNotPerform: true,
            },
          },
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
              description: "Apply moisturizer",
              doNotPerform: false,
            },
          },
        ],
      }).nextSteps,
    ).toEqual(["Do not: Hot showers", "Apply moisturizer"]);
  });

  it("words when a planned activity repeats, when its schedule is a timing", () => {
    expect(
      summarize({
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.IN_PROGRESS,
              description: "Apply moisturizer",
              scheduledTiming: {
                repeat: {
                  frequency: 2,
                  period: 1,
                  periodUnit: TIMING_PERIOD_UNIT.DAY,
                },
              },
            },
          },
        ],
      }).nextSteps,
    ).toEqual(["Apply moisturizer · 2 times per day"]);
  });

  it("gives no words or next steps for a plan whose clinic wrote none", () => {
    expect(summarize({})).toEqual(
      expect.objectContaining({ description: "", nextSteps: [], notes: [] }),
    );
  });
});
