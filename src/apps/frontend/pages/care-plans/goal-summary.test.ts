import type { WithId } from "@medplum/core";
import type { Goal, GoalTarget } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import {
  CODE_SYSTEM,
  CONTAINED_REFERENCE_PREFIX,
  GOAL_ACHIEVEMENT_STATUS,
  GOAL_LIFECYCLE_STATUS,
  HUMAN_NAME_USE,
  OBSERVATION_STATUS,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import {
  assertValidResource,
  codeFrom,
  oakDermatology,
} from "../../test-medplum";
import { showDatesInTimeZone } from "../../test-time-zone";
import { RecordSourceNames } from "../../types";
import { summarizeGoal } from "./goal-summary";

const oakSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
]);

const referenceTo = (resourceType: string, identifier: string) =>
  [resourceType, identifier].join(REFERENCE_SEGMENT_SEPARATOR);

const summarize = (overrides: Partial<Goal> = {}) =>
  summarizeGoal(
    assertValidResource({
      resourceType: RESOURCE_TYPE.GOAL,
      id: "fewer-flare-ups",
      lifecycleStatus: GOAL_LIFECYCLE_STATUS.ACTIVE,
      description: { text: "Fewer eczema flare-ups" },
      subject: { reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor") },
      ...overrides,
    } as WithId<Goal>),
    oakSourceNames,
  );

const ITCH_SCORE_TARGET: GoalTarget = { measure: { text: "Itch score" } };

const CLINIC_EXTENSION = {
  url: "https://fhir.oak-dermatology.example/StructureDefinition/target-note",
  valueString: "Reviewed at each visit",
};

const describeTarget = (target: GoalTarget) =>
  summarize({ target: [{ ...ITCH_SCORE_TARGET, ...target }] }).targets;

describe("summarizeGoal", () => {
  it("names the goal, its source and who set it, its status and progress, when it started, its target, what it is for, when its status changed and when it was received", () => {
    showDatesInTimeZone("America/Chicago");

    expect(
      summarize({
        achievementStatus: {
          coding: [
            {
              system: CODE_SYSTEM.GOAL_ACHIEVEMENT,
              code: GOAL_ACHIEVEMENT_STATUS.IN_PROGRESS,
              display: "In Progress",
            },
          ],
        },
        startDate: "2026-10-20",
        target: [
          {
            measure: { text: "Eczema flare-ups" },
            detailString: "No more than one a month",
            dueDate: "2027-01-20",
          },
        ],
        addresses: [
          {
            reference: referenceTo(RESOURCE_TYPE.CONDITION, "eczema"),
            display: "Eczema",
          },
        ],
        statusDate: "2026-10-28",
        statusReason: "Started a new cream",
        expressedBy: {
          reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, "mira"),
          display: "Dr. Mira",
        },
        note: [{ text: "Keep a flare-up diary." }],
        meta: {
          source: oakDermatology.address,
          lastUpdated: "2026-10-29T03:00:00.000Z",
        },
      }),
    ).toEqual({
      achievementStatus: "In progress",
      addresses: "Eczema",
      expressedBy: "Dr. Mira",
      identifier: "fewer-flare-ups",
      notes: [{ author: "", date: "", text: "Keep a flare-up diary." }],
      received: "October 28, 2026",
      source: oakDermatology.name,
      started: "October 20, 2026",
      status: "Active",
      statusChanged: "October 28, 2026 · Started a new cream",
      targets: [
        "Eczema flare-ups: No more than one a month · By January 20, 2027",
      ],
      title: "Fewer eczema flare-ups",
    });
  });

  it.each([
    [GOAL_LIFECYCLE_STATUS.PROPOSED, "Proposed"],
    [GOAL_LIFECYCLE_STATUS.PLANNED, "Planned"],
    [GOAL_LIFECYCLE_STATUS.ACCEPTED, "Accepted"],
    [GOAL_LIFECYCLE_STATUS.ACTIVE, "Active"],
    [GOAL_LIFECYCLE_STATUS.ON_HOLD, "On hold"],
    [GOAL_LIFECYCLE_STATUS.COMPLETED, "Completed"],
    [GOAL_LIFECYCLE_STATUS.CANCELLED, "Canceled"],
    [GOAL_LIFECYCLE_STATUS.REJECTED, "Rejected"],
    [GOAL_LIFECYCLE_STATUS.ENTERED_IN_ERROR, "Entered in error"],
  ])("words the lifecycle status %s as %s", (lifecycleStatus, words) => {
    expect(summarize({ lifecycleStatus }).status).toBe(words);
  });

  it.each([
    ["its text", { text: "Getting better" }, "Getting better"],
    [
      "the display of one of its codings",
      {
        coding: [
          {
            system: "https://fhir.oak-dermatology.example/progress",
            code: "1",
          },
          { system: CODE_SYSTEM.GOAL_ACHIEVEMENT, display: "Improving" },
        ],
      },
      "Improving",
    ],
    [
      "FHIR's code in words when no coding has a display",
      codeFrom(CODE_SYSTEM.GOAL_ACHIEVEMENT, GOAL_ACHIEVEMENT_STATUS.NO_CHANGE),
      "No change",
    ],
    [
      "nothing for another system's code with no display",
      codeFrom("https://fhir.oak-dermatology.example/progress", "2"),
      "",
    ],
  ])("names the goal's progress by %s", (_, achievementStatus, words) => {
    expect(summarize({ achievementStatus }).achievementStatus).toBe(words);
  });

  it("words FHIR's progress code the same way whether or not the clinic sent HL7's display", () => {
    const withDisplay = summarize({
      achievementStatus: {
        coding: [
          {
            system: CODE_SYSTEM.GOAL_ACHIEVEMENT,
            code: GOAL_ACHIEVEMENT_STATUS.IN_PROGRESS,
            display: "In Progress",
          },
        ],
      },
    });
    const withCodeOnly = summarize({
      achievementStatus: codeFrom(
        CODE_SYSTEM.GOAL_ACHIEVEMENT,
        GOAL_ACHIEVEMENT_STATUS.IN_PROGRESS,
      ),
    });

    expect(withDisplay.achievementStatus).toBe("In progress");
    expect(withCodeOnly.achievementStatus).toBe(withDisplay.achievementStatus);
  });

  it.each(Object.values(GOAL_ACHIEVEMENT_STATUS))(
    "words FHIR's progress code %s in sentence case",
    (code) => {
      expect(
        summarize({
          achievementStatus: codeFrom(CODE_SYSTEM.GOAL_ACHIEVEMENT, code),
        }).achievementStatus,
      ).toMatch(/^[A-Z][a-z]*( [a-z]+)*$/);
    },
  );

  it("shows no progress for a goal that records none", () => {
    expect(summarize().achievementStatus).toBe("");
  });

  it.each<[string, GoalTarget, string]>([
    [
      "an amount",
      { detailQuantity: { value: 7, unit: "%" } },
      "Itch score: 7%",
    ],
    [
      "a range",
      {
        detailRange: {
          low: { value: 2, unit: "kg" },
          high: { value: 4, unit: "kg" },
        },
      },
      "Itch score: 2 - 4 kg",
    ],
    [
      "a ratio, written as the rest of the portal writes one",
      {
        detailRatio: {
          numerator: { value: 1, unit: "flare-up" },
          denominator: { value: 1, unit: "month" },
        },
      },
      "Itch score: 1 flare-up:1 month",
    ],
    [
      "a ratio holding only an extension, which says nothing",
      { detailRatio: { extension: [CLINIC_EXTENSION] } },
      "Itch score",
    ],
    ["yes", { detailBoolean: true }, "Itch score: Yes"],
    ["no", { detailBoolean: false }, "Itch score: No"],
    ["a count of zero", { detailInteger: 0 }, "Itch score: 0"],
    [
      "words",
      { detailString: "Sleep through the night" },
      "Itch score: Sleep through the night",
    ],
    [
      "a code",
      { detailCodeableConcept: { text: "Clear skin" } },
      "Itch score: Clear skin",
    ],
  ])("describes a target given as %s", (_, target, description) => {
    expect(describeTarget(target)).toEqual([description]);
  });

  it("describes a target by what it measures alone, and one due a while after the start", () => {
    expect(
      summarize({
        target: [
          ITCH_SCORE_TARGET,
          {
            dueDuration: {
              value: 3,
              unit: "months",
              code: TIMING_PERIOD_UNIT.MONTH,
              system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
            },
          },
        ],
      }).targets,
    ).toEqual(["Itch score", "Within 3 months of the start"]);
  });

  it.each([
    [3, "Within 3 months of the start"],
    [1, "Within 1 month of the start"],
  ])(
    "names the time a target is due within by its UCUM code when the clinic gave no unit: %s",
    (value, due) => {
      expect(
        summarize({
          target: [
            {
              dueDuration: {
                value,
                code: TIMING_PERIOD_UNIT.MONTH,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
            },
          ],
        }).targets,
      ).toEqual([due]);
    },
  );

  it("lists each target once, in order, and skips one that says nothing", () => {
    expect(
      summarize({
        target: [
          {
            measure: { text: "Flare-ups" },
            detailString: "Fewer flare-ups",
            dueDate: "2027-01-20",
          },
          { extension: [CLINIC_EXTENSION] },
          {
            measure: { text: "Skin" },
            detailString: "Clear skin",
            dueDate: "2027-06",
          },
        ],
      }).targets,
    ).toEqual([
      "Flare-ups: Fewer flare-ups · By January 20, 2027",
      "Skin: Clear skin · By June 2027",
    ]);
  });

  it("dates the start in words when the clinic gave no date", () => {
    expect(
      summarize({ startCodeableConcept: { text: "After the next visit" } })
        .started,
    ).toBe("After the next visit");
  });

  it("names who set the goal from a practitioner the goal keeps inside itself, by the name in use", () => {
    expect(
      summarize({
        contained: [
          {
            resourceType: RESOURCE_TYPE.PRACTITIONER,
            id: "nurse",
            name: [
              { use: HUMAN_NAME_USE.OLD, given: ["Ana"], family: "Old" },
              {
                use: HUMAN_NAME_USE.OFFICIAL,
                given: ["Ana"],
                family: "Synthetic",
              },
            ],
          },
        ],
        expressedBy: { reference: `${CONTAINED_REFERENCE_PREFIX}nurse` },
      }).expressedBy,
    ).toBe("Ana Synthetic");
  });

  it("names no one when who set the goal is only a reference with no name", () => {
    expect(
      summarize({
        expressedBy: {
          reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, "mira"),
        },
      }).expressedBy,
    ).toBe("");
  });

  it("lists every named record the goal is for, and skips one with no name", () => {
    expect(
      summarize({
        addresses: [
          {
            reference: referenceTo(RESOURCE_TYPE.CONDITION, "eczema"),
            display: "Eczema",
          },
          { reference: referenceTo(RESOURCE_TYPE.CONDITION, "unnamed") },
          {
            reference: referenceTo(RESOURCE_TYPE.OBSERVATION, "itch"),
            display: "Itch score",
          },
        ],
      }).addresses,
    ).toBe("Eczema, Itch score");
  });

  it("names a record the goal is for that it keeps inside itself by its code, as a condition or a measurement", () => {
    expect(
      summarize({
        contained: [
          {
            resourceType: RESOURCE_TYPE.CONDITION,
            id: "eczema",
            code: { text: "Eczema" },
            subject: {
              reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor"),
            },
          },
          {
            resourceType: RESOURCE_TYPE.OBSERVATION,
            id: "itch",
            status: OBSERVATION_STATUS.FINAL,
            code: {
              coding: [
                {
                  system: "https://fhir.oak-dermatology.example/observation",
                  code: "itch",
                  display: "Itch score",
                },
              ],
            },
          },
        ],
        addresses: [
          { reference: `${CONTAINED_REFERENCE_PREFIX}eczema` },
          { reference: `${CONTAINED_REFERENCE_PREFIX}itch` },
        ],
      }).addresses,
    ).toBe("Eczema, Itch score");
  });

  it("calls a goal described only by a code with no name a goal", () => {
    expect(
      summarize({
        description: codeFrom("https://fhir.oak-dermatology.example/goal", "7"),
      }).title,
    ).toBe("Goal");
  });

  it("names no source for a goal from a source the portal cannot name", () => {
    expect(
      summarize({ meta: { source: "https://fhir.unknown.example" } }).source,
    ).toBe("");
  });

  it.each([
    ["Pacific/Kiritimati", "October 29, 2026"],
    ["Pacific/Pago_Pago", "October 28, 2026"],
  ])(
    "dates when the goal was received on the calendar of a patient in %s, and its start as the clinic wrote it",
    (timeZone, received) => {
      showDatesInTimeZone(timeZone);

      const goal = summarize({
        startDate: "2026-10-20",
        meta: { lastUpdated: "2026-10-28T21:10:00.000Z" },
      });

      expect(goal.received).toBe(received);
      expect(goal.started).toBe("October 20, 2026");
    },
  );
});
