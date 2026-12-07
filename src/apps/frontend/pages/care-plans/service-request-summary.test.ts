import type { WithId } from "@medplum/core";
import type { ServiceRequest } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import {
  CONTAINED_REFERENCE_PREFIX,
  OBSERVATION_STATUS,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
  SERVICE_REQUEST_INTENT,
  SERVICE_REQUEST_STATUS,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import {
  assertValidResource,
  codeFrom,
  oakDermatology,
} from "../../test-medplum";
import { showDatesInTimeZone } from "../../test-time-zone";
import { RecordSourceNames } from "../../types";
import { summarizeServiceRequest } from "./service-request-summary";

const oakSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
]);

const referenceTo = (resourceType: string, identifier: string) =>
  [resourceType, identifier].join(REFERENCE_SEGMENT_SEPARATOR);

const summarize = (overrides: Partial<ServiceRequest> = {}) =>
  summarizeServiceRequest(
    assertValidResource({
      resourceType: RESOURCE_TYPE.SERVICE_REQUEST,
      id: "patch-testing",
      status: SERVICE_REQUEST_STATUS.ACTIVE,
      intent: SERVICE_REQUEST_INTENT.ORDER,
      subject: { reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor") },
      ...overrides,
    } as WithId<ServiceRequest>),
    oakSourceNames,
  );

describe("summarizeServiceRequest", () => {
  it("names what was asked for, its source and who asked, its status, when it was requested and should happen, who should do it and why, the patient's instructions and when it was received", () => {
    showDatesInTimeZone("America/Chicago");

    expect(
      summarize({
        code: { text: "Referral to an allergy clinic for patch testing" },
        authoredOn: "2026-10-20",
        occurrencePeriod: { start: "2026-11-10", end: "2026-11-24" },
        requester: {
          reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, "mira"),
          display: "Dr. Mira",
        },
        performer: [{ display: "Allergy clinic" }],
        reasonCode: [{ text: "Eczema flare-ups" }],
        patientInstruction: "The allergy clinic will call you to book a visit.",
        note: [{ text: "Urgent if the rash spreads." }],
        meta: {
          source: oakDermatology.address,
          lastUpdated: "2026-10-29T03:00:00.000Z",
        },
      }),
    ).toEqual({
      identifier: "patch-testing",
      instruction: "The allergy clinic will call you to book a visit.",
      notes: [{ author: "", date: "", text: "Urgent if the rash spreads." }],
      occurrence: "November 10, 2026 - November 24, 2026",
      performers: "Allergy clinic",
      reasons: "Eczema flare-ups",
      received: "October 28, 2026",
      requested: "October 20, 2026",
      requester: "Dr. Mira",
      source: oakDermatology.name,
      status: "Open",
      title: "Referral to an allergy clinic for patch testing",
    });
  });

  it.each([
    [SERVICE_REQUEST_STATUS.ACTIVE, "Open"],
    [SERVICE_REQUEST_STATUS.ON_HOLD, "On hold"],
    [SERVICE_REQUEST_STATUS.COMPLETED, "Completed"],
    [SERVICE_REQUEST_STATUS.REVOKED, "Canceled"],
    [SERVICE_REQUEST_STATUS.UNKNOWN, "Status unknown"],
    [SERVICE_REQUEST_STATUS.DRAFT, "Draft"],
    [SERVICE_REQUEST_STATUS.ENTERED_IN_ERROR, "Entered in error"],
  ])("words the status %s as %s", (status, words) => {
    expect(summarize({ status }).status).toBe(words);
  });

  it.each<[string, Partial<ServiceRequest>, string]>([
    [
      "the display of one of its codings",
      {
        code: {
          coding: [
            { system: "https://fhir.oak-dermatology.example/order", code: "1" },
            { display: "Patch test" },
          ],
        },
      },
      "Patch test",
    ],
    [
      "its first named category when its code has no name",
      {
        code: codeFrom("https://fhir.oak-dermatology.example/order", "1"),
        category: [
          codeFrom("https://fhir.oak-dermatology.example/kind", "2"),
          { text: "Referral" },
        ],
      },
      "Referral",
    ],
    ["what it is when nothing names it", {}, "Referral or order"],
    [
      "what must not be done when the clinic says so",
      { code: { text: "Patch testing" }, doNotPerform: true },
      "Do not: Patch testing",
    ],
  ])("names the request by %s", (_, overrides, title) => {
    expect(summarize(overrides).title).toBe(title);
  });

  it.each<[string, Partial<ServiceRequest>, string]>([
    ["a date", { occurrenceDateTime: "2026-11-10" }, "November 10, 2026"],
    [
      "a time, on the patient's own clock",
      { occurrenceDateTime: "2026-11-10T15:30:00.000Z" },
      "November 10, 2026 · 9:30 AM Central Time",
    ],
    [
      "a period with only a start",
      { occurrencePeriod: { start: "2026-11-10" } },
      "From November 10, 2026",
    ],
    [
      "a schedule, naming each day once",
      {
        occurrenceTiming: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.WEEK,
          },
          event: ["2026-11-10T15:00:00.000Z", "2026-11-10T22:00:00.000Z"],
        },
      },
      "Weekly · November 10, 2026",
    ],
    [
      "a schedule given only as a code, by the code's words",
      { occurrenceTiming: { code: { text: "Every three months" } } },
      "Every three months",
    ],
    [
      "a schedule given only as a coding, by its display",
      {
        occurrenceTiming: {
          code: {
            coding: [
              {
                system: "https://fhir.oak-dermatology.example/schedule",
                code: "every-three-months",
                display: "Every three months",
              },
            ],
          },
        },
      },
      "Every three months",
    ],
    [
      "a schedule with both a repeat and a code, by the repeat",
      {
        occurrenceTiming: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.WEEK,
          },
          code: { text: "Every three months" },
        },
      },
      "Weekly",
    ],
    ["nothing", {}, ""],
  ])("says when the request should happen given %s", (_, overrides, when) => {
    showDatesInTimeZone("America/Chicago");

    expect(summarize(overrides).occurrence).toBe(when);
  });

  it("lists every named reason, coded or a linked record, and skips one with no name", () => {
    expect(
      summarize({
        reasonCode: [
          { text: "Eczema flare-ups" },
          codeFrom("https://fhir.oak-dermatology.example/reason", "3"),
        ],
        reasonReference: [
          {
            reference: referenceTo(RESOURCE_TYPE.CONDITION, "eczema"),
            display: "Eczema",
          },
          { reference: referenceTo(RESOURCE_TYPE.CONDITION, "unnamed") },
        ],
      }).reasons,
    ).toBe("Eczema flare-ups, Eczema");
  });

  it("names a reason the request keeps inside itself by its code, as a condition or a measurement", () => {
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
          {
            resourceType: RESOURCE_TYPE.CONDITION,
            id: "uncoded",
            subject: {
              reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor"),
            },
          },
        ],
        reasonReference: [
          { reference: `${CONTAINED_REFERENCE_PREFIX}eczema` },
          { reference: `${CONTAINED_REFERENCE_PREFIX}itch` },
          { reference: `${CONTAINED_REFERENCE_PREFIX}uncoded` },
        ],
      }).reasons,
    ).toBe("Eczema, Itch score");
  });

  it("lists every named performer, one the request keeps inside itself included, and skips one with no name", () => {
    expect(
      summarize({
        contained: [
          {
            resourceType: RESOURCE_TYPE.ORGANIZATION,
            id: "allergy-clinic",
            name: "Allergy Synthetic Clinic",
          },
        ],
        performer: [
          { reference: `${CONTAINED_REFERENCE_PREFIX}allergy-clinic` },
          { reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, "unnamed") },
          { display: "Dr. Ruth" },
        ],
      }).performers,
    ).toBe("Allergy Synthetic Clinic, Dr. Ruth");
  });

  it("names no one when who asked is only a reference with no name", () => {
    expect(
      summarize({
        requester: {
          reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, "mira"),
        },
      }).requester,
    ).toBe("");
  });

  it.each([
    ["Pacific/Kiritimati", "October 29, 2026"],
    ["Pacific/Pago_Pago", "October 28, 2026"],
  ])(
    "dates when the request was received on the calendar of a patient in %s, and when it was requested as the clinic wrote it",
    (timeZone, received) => {
      showDatesInTimeZone(timeZone);

      const serviceRequest = summarize({
        authoredOn: "2026-10-20",
        meta: { lastUpdated: "2026-10-28T21:10:00.000Z" },
      });

      expect(serviceRequest.received).toBe(received);
      expect(serviceRequest.requested).toBe("October 20, 2026");
    },
  );
});
