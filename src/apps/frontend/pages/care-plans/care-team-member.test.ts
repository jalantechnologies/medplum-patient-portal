import type { WithId } from "@medplum/core";
import type { CareTeam, CareTeamParticipant } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import {
  CARE_TEAM_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  HUMAN_NAME_USE,
  REFERENCE_HISTORY_SEGMENT,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import {
  assertValidResource,
  mapleDental,
  oakDermatology,
} from "../../test-medplum";
import { showDatesInTimeZone } from "../../test-time-zone";
import { RecordSourceNames } from "../../types";
import {
  listCareTeamMembers,
  summarizeCareTeam,
  type CareTeamSummary,
} from "./care-team-member";

const recordSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
  [mapleDental.address, mapleDental.name],
]);

const NOW = new Date("2026-11-30T12:00:00.000Z");

const referenceTo = (resourceType: string, identifier: string) =>
  [resourceType, identifier].join(REFERENCE_SEGMENT_SEPARATOR);

const clinician = (
  identifier: string,
  display: string | undefined,
  overrides: Partial<CareTeamParticipant> = {},
): CareTeamParticipant => ({
  member: {
    reference: referenceTo(RESOURCE_TYPE.PRACTITIONER, identifier),
    display,
  },
  ...overrides,
});

const summarize = (
  participant: CareTeamParticipant[],
  overrides: Partial<CareTeam> = {},
  now = NOW,
): CareTeamSummary =>
  summarizeCareTeam(
    assertValidResource({
      resourceType: RESOURCE_TYPE.CARE_TEAM,
      id: "eczema-care-team",
      status: CARE_TEAM_STATUS.ACTIVE,
      participant,
      meta: { source: oakDermatology.address },
      ...overrides,
    } as WithId<CareTeam>),
    { now, recordSourceNames },
  );

const nameMembers = (careTeam: CareTeamSummary) =>
  careTeam.members.map(({ name }) => name);

describe("summarizeCareTeam", () => {
  it("names each clinician with the clinic the team came from and every named role", () => {
    expect(
      summarize([
        clinician("mira", "Dr. Mira Synthetic", {
          role: [
            { text: "Dermatologist" },
            { coding: [{ display: "Eczema lead" }] },
            { coding: [{ code: "unnamed" }] },
          ],
        }),
      ]).members,
    ).toEqual([
      {
        clinic: oakDermatology.name,
        identifier: `${oakDermatology.address} ${referenceTo(RESOURCE_TYPE.PRACTITIONER, "mira")}`,
        name: "Dr. Mira Synthetic",
        roles: ["Dermatologist", "Eczema lead"],
      },
    ]);
  });

  it("lists a practitioner and a practitioner's role, and leaves out the patient, a relative, a clinic and another care team", () => {
    expect(
      nameMembers(
        summarize([
          clinician("mira", "Dr. Mira Synthetic"),
          {
            member: {
              reference: referenceTo(RESOURCE_TYPE.PRACTITIONER_ROLE, "nurse"),
              display: "Nurse Ana Synthetic",
            },
          },
          {
            member: {
              reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor"),
              display: "Eleanor Synthetic",
            },
          },
          {
            member: {
              reference: referenceTo(RESOURCE_TYPE.RELATED_PERSON, "daughter"),
              display: "Riley Synthetic",
            },
          },
          {
            member: {
              reference: referenceTo(RESOURCE_TYPE.ORGANIZATION, "oak"),
              display: oakDermatology.name,
            },
          },
          {
            member: {
              reference: referenceTo(RESOURCE_TYPE.CARE_TEAM, "allergy"),
              display: "Allergy team",
            },
          },
        ]),
      ),
    ).toEqual(["Dr. Mira Synthetic", "Nurse Ana Synthetic"]);
  });

  it("lists a practitioner the team keeps inside itself, by the name in use, and leaves out a relative kept the same way", () => {
    expect(
      nameMembers(
        summarize(
          [
            {
              member: { reference: `${CONTAINED_REFERENCE_PREFIX}clinician` },
            },
            {
              member: { reference: `${CONTAINED_REFERENCE_PREFIX}relative` },
            },
          ],
          {
            contained: [
              {
                resourceType: RESOURCE_TYPE.PRACTITIONER,
                id: "clinician",
                name: [
                  { use: HUMAN_NAME_USE.OLD, given: ["Lena"], family: "Old" },
                  {
                    use: HUMAN_NAME_USE.OFFICIAL,
                    given: ["Lena"],
                    family: "Synthetic",
                  },
                ],
              },
              {
                resourceType: RESOURCE_TYPE.RELATED_PERSON,
                id: "relative",
                patient: {
                  reference: referenceTo(RESOURCE_TYPE.PATIENT, "eleanor"),
                },
                name: [{ given: ["Riley"], family: "Synthetic" }],
              },
            ],
          },
        ),
      ),
    ).toEqual(["Lena Synthetic"]);
  });

  it("lists a member named only by display when the team says it is a practitioner, and leaves out one of unknown kind or with no name", () => {
    expect(
      nameMembers(
        summarize([
          {
            member: {
              type: RESOURCE_TYPE.PRACTITIONER,
              display: "Dr. Ruth Synthetic",
            },
          },
          { member: { display: "Someone" } },
          clinician("unnamed", undefined),
          { role: [{ text: "Dermatologist" }] },
        ]),
      ),
    ).toEqual(["Dr. Ruth Synthetic"]);
  });

  it.each([
    ["a date before today", "2026-11-29", false],
    ["today", "2026-11-30", true],
    ["a month before this one", "2026-10", false],
    ["this month", "2026-11", true],
    ["a year before this one", "2025", false],
    ["this year", "2026", true],
    ["a time that has passed", "2026-11-30T11:59:00.000Z", false],
    ["a time still to come", "2026-11-30T12:01:00.000Z", true],
  ])(
    "lists a clinician whose part on the team ends on %s only while it has not ended",
    (_, end, isListed) => {
      showDatesInTimeZone("UTC");

      expect(
        nameMembers(
          summarize([
            clinician("mira", "Dr. Mira Synthetic", { period: { end } }),
          ]),
        ),
      ).toEqual(isListed ? ["Dr. Mira Synthetic"] : []);
    },
  );

  it.each([
    ["a date after today", "2026-12-01", false],
    ["today", "2026-11-30", true],
    ["a month after this one", "2026-12", false],
    ["this month", "2026-11", true],
    ["a time still to come", "2026-11-30T12:01:00.000Z", false],
    ["a time that has passed", "2026-11-30T11:59:00.000Z", true],
  ])(
    "lists a clinician whose part on the team starts on %s only once it has started",
    (_, start, isListed) => {
      showDatesInTimeZone("UTC");

      expect(
        nameMembers(
          summarize([
            clinician("mira", "Dr. Mira Synthetic", { period: { start } }),
          ]),
        ),
      ).toEqual(isListed ? ["Dr. Mira Synthetic"] : []);
    },
  );

  it.each([
    ["has ended, though it is still marked active", { end: "2026-11-29" }],
    ["has not started yet", { start: "2026-12-01" }],
  ])("lists no one from a team whose own period %s", (_, period) => {
    showDatesInTimeZone("UTC");

    expect(
      nameMembers(
        summarize([clinician("mira", "Dr. Mira Synthetic")], { period }),
      ),
    ).toEqual([]);
  });

  it("lists the clinicians of a team whose own period has started and not ended", () => {
    showDatesInTimeZone("UTC");

    expect(
      nameMembers(
        summarize([clinician("mira", "Dr. Mira Synthetic")], {
          period: { start: "2026-10-20", end: "2026-11-30" },
        }),
      ),
    ).toEqual(["Dr. Mira Synthetic"]);
  });

  it("lists a clinician whose part on the team has started and has no end", () => {
    expect(
      nameMembers(
        summarize([
          clinician("mira", "Dr. Mira Synthetic", {
            period: { start: "2026-10-20" },
          }),
        ]),
      ),
    ).toEqual(["Dr. Mira Synthetic"]);
  });

  it.each([
    [
      "Pacific/Kiritimati",
      "already the next year",
      "2026-12-31T12:00:00.000Z",
      "2026-12-31",
      [],
    ],
    [
      "Pacific/Kiritimati",
      "already the next month",
      "2026-11-30T12:00:00.000Z",
      "2026-11-30",
      [],
    ],
    [
      "Pacific/Kiritimati",
      "already the next day",
      "2026-11-29T12:00:00.000Z",
      "2026-11-29",
      [],
    ],
    [
      "Pacific/Pago_Pago",
      "still the day before",
      "2026-11-30T05:00:00.000Z",
      "2026-11-29",
      ["Dr. Mira Synthetic"],
    ],
  ])(
    "reads an end date on the calendar of a patient in %s, where it is %s",
    (timeZone, _, now, end, names) => {
      showDatesInTimeZone(timeZone);

      expect(
        nameMembers(
          summarize(
            [clinician("mira", "Dr. Mira Synthetic", { period: { end } })],
            {},
            new Date(now),
          ),
        ),
      ).toEqual(names);
    },
  );

  it("names no clinic for a team from a source the portal cannot name", () => {
    expect(
      summarize([clinician("mira", "Dr. Mira Synthetic")], {
        meta: { source: "https://fhir.unknown.example" },
      }).members[0].clinic,
    ).toBe("");
  });
});

describe("listCareTeamMembers", () => {
  it("lists a clinician on several teams of one clinic once, with each of their roles once, in the order first listed", () => {
    expect(
      listCareTeamMembers([
        summarize([
          clinician("mira", "Dr. Mira Synthetic", {
            role: [{ text: "Dermatologist" }],
          }),
          clinician("ana", "Nurse Ana Synthetic"),
        ]),
        summarize([
          clinician("mira", "Dr. Mira Synthetic", {
            role: [{ text: "Dermatologist" }, { text: "Eczema lead" }],
          }),
        ]),
      ]).map(({ name, roles }) => ({ name, roles })),
    ).toEqual([
      { name: "Dr. Mira Synthetic", roles: ["Dermatologist", "Eczema lead"] },
      { name: "Nurse Ana Synthetic", roles: [] },
    ]);
  });

  it("lists a clinician once for each clinic whose team they are on", () => {
    expect(
      listCareTeamMembers([
        summarize([clinician("mira", "Dr. Mira Synthetic")]),
        summarize([clinician("mira", "Dr. Mira Synthetic")], {
          meta: { source: mapleDental.address },
        }),
      ]).map(({ clinic, name }) => ({ clinic, name })),
    ).toEqual([
      { clinic: oakDermatology.name, name: "Dr. Mira Synthetic" },
      { clinic: mapleDental.name, name: "Dr. Mira Synthetic" },
    ]);
  });

  it("lists a clinician once when one team names a version of their record and another names the record itself", () => {
    const versionedReference = [
      RESOURCE_TYPE.PRACTITIONER,
      "mira",
      REFERENCE_HISTORY_SEGMENT,
      "2",
    ].join(REFERENCE_SEGMENT_SEPARATOR);

    expect(
      listCareTeamMembers([
        summarize([
          {
            member: {
              reference: versionedReference,
              display: "Dr. Mira Synthetic",
            },
            role: [{ text: "Dermatologist" }],
          },
        ]),
        summarize([
          clinician("mira", "Dr. Mira Synthetic", {
            role: [{ text: "Eczema lead" }],
          }),
        ]),
      ]).map(({ name, roles }) => ({ name, roles })),
    ).toEqual([
      { name: "Dr. Mira Synthetic", roles: ["Dermatologist", "Eczema lead"] },
    ]);
  });

  it("lists two clinicians of one name at one clinic apart, and one kept inside two teams once", () => {
    const containedClinician = (identifier: string) =>
      summarize(
        [
          {
            member: { reference: `${CONTAINED_REFERENCE_PREFIX}${identifier}` },
          },
        ],
        {
          contained: [
            {
              resourceType: RESOURCE_TYPE.PRACTITIONER,
              id: identifier,
              name: [{ given: ["Lena"], family: "Synthetic" }],
            },
          ],
        },
      );

    expect(
      listCareTeamMembers([
        summarize([
          clinician("first", "Dr. Sam Synthetic"),
          clinician("second", "Dr. Sam Synthetic"),
        ]),
        containedClinician("lena"),
        containedClinician("same-lena"),
      ]).map(({ name }) => name),
    ).toEqual(["Dr. Sam Synthetic", "Dr. Sam Synthetic", "Lena Synthetic"]);
  });
});
