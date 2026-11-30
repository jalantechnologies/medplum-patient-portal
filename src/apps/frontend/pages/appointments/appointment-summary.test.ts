import { createReference, type WithId } from "@medplum/core";
import type {
  Appointment,
  AppointmentParticipant,
  Location,
} from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  REFERENCE_HISTORY_SEGMENT,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import { oakDermatology } from "../../test-medplum";
import { showDatesInChicago } from "../../test-time-zone";
import { RecordSourceNames } from "../../types";
import { summarizeAppointment } from "./appointment-summary";

const oakSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
]);

const oakOffice: WithId<Location> = {
  resourceType: RESOURCE_TYPE.LOCATION,
  id: "oak-office",
  name: "Oak Synthetic Dermatology office",
  address: { line: ["120 Example Lane"], city: "Austin", state: "TX" },
};

const takePart = (
  actor: AppointmentParticipant["actor"],
): AppointmentParticipant => ({
  actor,
  status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
});

const takePartAsClinician = (identifier: string, display?: string) =>
  takePart({
    reference: `${RESOURCE_TYPE.PRACTITIONER}/${identifier}`,
    display,
  });

const takePartAsPlace = (identifier: string, display?: string) =>
  takePart({ reference: `${RESOURCE_TYPE.LOCATION}/${identifier}`, display });

const summarize = (
  overrides: Partial<Appointment>,
  locations: WithId<Location>[] = [],
) =>
  summarizeAppointment(
    {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      id: "care-review",
      status: APPOINTMENT_STATUS.BOOKED,
      participant: [takePart(createReference(HomerSimpson))],
      ...overrides,
    },
    {
      locations: new Map(locations.map((location) => [location.id, location])),
      nextPosition: null,
      resources: [],
    },
    oakSourceNames,
  );

describe("summarizeAppointment", () => {
  it.each([
    [APPOINTMENT_STATUS.BOOKED, "Scheduled"],
    [APPOINTMENT_STATUS.FULFILLED, "Completed"],
    [APPOINTMENT_STATUS.NO_SHOW, "Missed"],
    [APPOINTMENT_STATUS.PENDING, "Awaiting confirmation"],
    [APPOINTMENT_STATUS.WAITLIST, "On the waitlist"],
    [APPOINTMENT_STATUS.CHECKED_IN, "Checked in"],
    [APPOINTMENT_STATUS.ARRIVED, "Arrived"],
    [APPOINTMENT_STATUS.CANCELLED, "Canceled"],
    [APPOINTMENT_STATUS.PROPOSED, "Proposed"],
    [APPOINTMENT_STATUS.ENTERED_IN_ERROR, "Entered in error"],
  ])("words a visit that is %s as %s", (status, words) => {
    expect(summarize({ status }).status).toBe(words);
  });

  it("names the visit's clinicians, each once, and neither the patient nor the place", () => {
    const { clinician: clinicians } = summarize(
      {
        participant: [
          takePart(createReference(HomerSimpson)),
          takePartAsClinician("mira-chen", "Dr. Mira Synthetic"),
          takePart({
            reference: `${RESOURCE_TYPE.PRACTITIONER_ROLE}/dermatology-nurse`,
            display: "Nurse Jordan Synthetic",
          }),
          takePartAsClinician("mira-chen-again", "Dr. Mira Synthetic"),
          takePartAsClinician("unnamed"),
          takePartAsPlace(oakOffice.id, "Oak office"),
        ],
      },
      [oakOffice],
    );

    expect(clinicians).toBe("Dr. Mira Synthetic, Nurse Jordan Synthetic");
  });

  it("leaves out a clinician who declined the visit", () => {
    expect(
      summarize({
        participant: [
          takePartAsClinician("mira-chen", "Dr. Mira Synthetic"),
          {
            actor: {
              reference: `${RESOURCE_TYPE.PRACTITIONER}/lena-park`,
              display: "Dr. Lena Synthetic",
            },
            status: APPOINTMENT_PARTICIPANT_STATUS.DECLINED,
          },
        ],
      }).clinician,
    ).toBe("Dr. Mira Synthetic");
  });

  it("leaves out a participant that is only a kind of role, with no one named", () => {
    expect(
      summarize({
        participant: [
          takePart(createReference(HomerSimpson)),
          {
            type: [{ text: "Interpreter" }],
            status: APPOINTMENT_PARTICIPANT_STATUS.NEEDS_ACTION,
          },
        ],
      }).clinician,
    ).toBe("");
  });

  it("gives the address of the visit's place, read with the visit", () => {
    expect(
      summarize(
        { participant: [takePartAsPlace(oakOffice.id, "Oak office")] },
        [oakOffice],
      ).address,
    ).toBe("120 Example Lane, Austin, TX");
  });

  it("gives an address written only as text as it is written", () => {
    expect(
      summarize({ participant: [takePartAsPlace("annex")] }, [
        {
          ...oakOffice,
          id: "annex",
          address: { text: "Second floor, 120 Example Lane" },
        },
      ]).address,
    ).toBe("Second floor, 120 Example Lane");
  });

  it("names a place with no address by its name, and a place it could not read by the name on the visit", () => {
    expect(
      summarize(
        {
          participant: [
            takePartAsPlace("annex"),
            takePartAsPlace("closed-office", "Old office"),
          ],
        },
        [{ ...oakOffice, id: "annex", address: undefined }],
      ).address,
    ).toBe("Oak Synthetic Dermatology office, Old office");
  });

  it("gives the address of a place the visit names by one of its versions", () => {
    expect(
      summarize(
        {
          participant: [
            takePart({
              reference: `${RESOURCE_TYPE.LOCATION}/${oakOffice.id}/${REFERENCE_HISTORY_SEGMENT}/2`,
            }),
          ],
        },
        [oakOffice],
      ).address,
    ).toBe("120 Example Lane, Austin, TX");
  });

  it("names a clinician and a place the visit names by their kind alone, with no reference", () => {
    const summary = summarize({
      participant: [
        takePart({
          type: RESOURCE_TYPE.PRACTITIONER,
          display: "Dr. Mira Synthetic",
        }),
        takePart({
          type: RESOURCE_TYPE.LOCATION,
          display: "Oak Synthetic Dermatology, Suite 200",
        }),
      ],
    });

    expect(summary.clinician).toBe("Dr. Mira Synthetic");
    expect(summary.address).toBe("Oak Synthetic Dermatology, Suite 200");
  });

  it("reads a place and a clinician kept inside the visit", () => {
    const summary = summarize({
      contained: [
        { ...oakOffice, id: "office" },
        {
          resourceType: RESOURCE_TYPE.PRACTITIONER,
          id: "doctor",
          name: [{ prefix: ["Dr."], given: ["Mira"], family: "Synthetic" }],
        },
      ],
      participant: [
        takePart({ reference: `${CONTAINED_REFERENCE_PREFIX}office` }),
        takePart({ reference: `${CONTAINED_REFERENCE_PREFIX}doctor` }),
      ],
    });

    expect(summary.address).toBe("120 Example Lane, Austin, TX");
    expect(summary.clinician).toBe("Dr. Mira Synthetic");
  });

  it("names nothing for a reference to something the visit does not keep inside it", () => {
    const summary = summarize({
      participant: [
        takePart({ reference: `${CONTAINED_REFERENCE_PREFIX}missing` }),
      ],
    });

    expect(summary.address).toBe("");
    expect(summary.clinician).toBe("");
  });

  it("gives no address to a visit with no place", () => {
    expect(summarize({}).address).toBe("");
  });

  it("names the clinic the visit came from", () => {
    expect(summarize({ meta: { source: oakDermatology.address } }).clinic).toBe(
      oakDermatology.name,
    );
  });

  it.each([
    [
      "its description",
      {
        description: "Care review",
        serviceType: [{ text: "Dermatology" }],
      },
      "Care review",
    ],
    [
      "the first service type with a name, when it has no description",
      {
        serviceType: [{}, { text: "Dermatology" }],
        appointmentType: { text: "Follow-up" },
      },
      "Dermatology",
    ],
    [
      "its appointment type, when it has no description or service type",
      { appointmentType: { text: "Follow-up" } },
      "Follow-up",
    ],
    ["Visit, when nothing names it", {}, "Visit"],
  ])("names a visit by %s", (_, overrides, title) => {
    expect(summarize(overrides).title).toBe(title);
  });

  it("gives the visit's day and time in the patient's own time zone", () => {
    showDatesInChicago();

    expect(summarize({ start: "2026-11-03T16:30:00Z" }).when).toBe(
      "November 3, 2026 · 10:30 AM Central Time",
    );
  });

  it("gives no time to a visit with no start", () => {
    expect(summarize({}).when).toBe("");
  });

  it("keeps the clinic's preparation as it was written, and none when there is none", () => {
    expect(
      summarize({
        patientInstruction: "Bring your medication list and questions.",
      }).preparation,
    ).toBe("Bring your medication list and questions.");
    expect(summarize({}).preparation).toBe("");
  });

  it("keeps the visit's identifier", () => {
    expect(summarize({}).identifier).toBe("care-review");
  });
});
