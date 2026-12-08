import { createReference, type WithId } from "@medplum/core";
import type { Consent, Patient } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import {
  CODE_SYSTEM,
  CONFIDENTIALITY,
  CONSENT_CODING,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  FAMILY_ROLE,
  HUMAN_NAME_USE,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import { assertValidResource } from "../../test-medplum";
import { showDatesInTimeZone } from "../../test-time-zone";
import {
  summarizeFamilyMembers,
  summarizeRequests,
} from "./family-member-summary";

const createPatient = (
  identifier: string,
  name: Patient["name"],
): WithId<Patient> => ({
  resourceType: RESOURCE_TYPE.PATIENT,
  id: identifier,
  name,
});

const account = createPatient("synthetic-account", [
  { given: ["Eleanor"], family: "Synthetic" },
]);
const theo = createPatient("synthetic-theo", [
  { given: ["Theo"], family: "Synthetic" },
]);
const robert = createPatient("synthetic-robert", [
  { given: ["Robert"], family: "Synthetic" },
]);
const stranger = createPatient("synthetic-stranger", [
  { given: ["Avery"], family: "Synthetic" },
]);

const NOW = new Date("2026-12-08T15:00:00Z");

let consentNumber = 0;

const createConsent = (
  patient: Consent["patient"],
  overrides: Partial<Consent> = {},
): WithId<Consent> => {
  consentNumber += 1;
  return assertValidResource({
    resourceType: RESOURCE_TYPE.CONSENT,
    id: `synthetic-consent-${consentNumber}`,
    status: CONSENT_STATUS.ACTIVE,
    scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
    category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
    policyRule: { coding: [CONSENT_CODING.OPT_IN] },
    patient,
    dateTime: "2026-10-20T09:00:00-05:00",
    provision: {
      type: CONSENT_PROVISION_TYPE.PERMIT,
      actor: [
        {
          role: { coding: [FAMILY_ROLE.PARENT] },
          reference: createReference(account),
        },
      ],
    },
    ...overrides,
  }) as WithId<Consent>;
};

const summarizeOne = (consents: WithId<Consent>[], patient = theo) =>
  summarizeFamilyMembers(account, [account, patient], consents, NOW)[0];

const resourceTypeClass = (code: string) => ({
  system: CODE_SYSTEM.RESOURCE_TYPE,
  code,
});

describe("summarizeFamilyMembers", () => {
  it("lists every record the account opens other than its own, by the name in use, in alphabetical order", () => {
    const ada = createPatient("synthetic-ada", [
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Ada"], family: "Hart" },
      { use: HUMAN_NAME_USE.OFFICIAL, given: ["Ada"], family: "Synthetic" },
    ]);

    expect(
      summarizeFamilyMembers(
        account,
        [theo, account, robert, ada],
        [],
        NOW,
      ).map(({ name }) => name),
    ).toEqual(["Ada Synthetic", "Robert Synthetic", "Theo Synthetic"]);
  });

  it("names a record with no name as an unnamed person", () => {
    expect(
      summarizeOne([], createPatient("synthetic-unnamed", undefined)).name,
    ).toBe("Unnamed person");
  });

  it("describes a record the clinic approved in full: the relationship, the basis, the whole record and when access ends", () => {
    showDatesInTimeZone("America/Chicago");

    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          sourceAttachment: { title: "Parent of a minor" },
          provision: {
            type: CONSENT_PROVISION_TYPE.PERMIT,
            period: { start: "2026-10-20", end: "2037-04-17" },
            actor: [
              {
                role: { coding: [FAMILY_ROLE.PARENT] },
                reference: createReference(account),
              },
            ],
          },
        }),
      ]),
    ).toEqual({
      accessEnd: "Ends April 17, 2037",
      basis: "Parent of a minor",
      covers: "Covers their whole record",
      isLimited: false,
      leavesOut: "Leaves out nothing the clinic has listed",
      name: "Theo Synthetic",
      patient: theo,
      relationship: "Your child",
    });
  });

  it("describes limited access: the kinds of record it covers and those it leaves out, by kind and by label", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        provision: {
          type: CONSENT_PROVISION_TYPE.PERMIT,
          class: [
            resourceTypeClass(RESOURCE_TYPE.APPOINTMENT),
            resourceTypeClass(RESOURCE_TYPE.CARE_PLAN),
            resourceTypeClass(RESOURCE_TYPE.APPOINTMENT),
          ],
          provision: [
            {
              type: CONSENT_PROVISION_TYPE.DENY,
              securityLabel: [CONFIDENTIALITY.RESTRICTED],
            },
            {
              type: CONSENT_PROVISION_TYPE.DENY,
              class: [resourceTypeClass(RESOURCE_TYPE.GOAL)],
              securityLabel: [
                { system: CODE_SYSTEM.CONFIDENTIALITY, code: "V" },
              ],
            },
            {
              type: CONSENT_PROVISION_TYPE.PERMIT,
              class: [resourceTypeClass(RESOURCE_TYPE.CONDITION)],
            },
          ],
        },
      }),
    ]);

    expect(summary.isLimited).toBe(true);
    expect(summary.covers).toBe("Covers appointments and care plans");
    expect(summary.leavesOut).toBe(
      "Leaves out records marked restricted, goals, and records marked V",
    );
  });

  it("names a kind of record the portal does not show by the clinic's own words, or its code", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        provision: {
          type: CONSENT_PROVISION_TYPE.PERMIT,
          class: [
            resourceTypeClass(RESOURCE_TYPE.APPOINTMENT),
            {
              system: "https://fhir.pine-family-clinic.example/record-kinds",
              code: "summary",
              display: "shared summaries",
            },
            resourceTypeClass("DocumentReference"),
          ],
        },
      }),
    ]);

    expect(summary.covers).toBe(
      "Covers appointments, shared summaries, and DocumentReference",
    );
  });

  it("counts access that only leaves things out as limited", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        provision: {
          type: CONSENT_PROVISION_TYPE.PERMIT,
          provision: [
            {
              type: CONSENT_PROVISION_TYPE.DENY,
              securityLabel: [CONFIDENTIALITY.RESTRICTED],
            },
          ],
        },
      }),
    ]);

    expect(summary.isLimited).toBe(true);
    expect(summary.covers).toBe("Covers their whole record");
    expect(summary.leavesOut).toBe("Leaves out records marked restricted");
  });

  it("uses the newest approval of a record that the clinic approved more than once", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        dateTime: "2025-01-10T09:00:00-06:00",
        sourceAttachment: { title: "Legal guardian" },
      }),
      createConsent(createReference(theo), {
        dateTime: "2026-10-20T09:00:00-05:00",
        sourceAttachment: { title: "Parent of a minor" },
      }),
      createConsent(createReference(theo), {
        dateTime: "2026-01-05T09:00:00-06:00",
        sourceAttachment: { title: "Foster parent" },
      }),
    ]);

    expect(summary.basis).toBe("Parent of a minor");
  });

  it("ignores requests, ended approvals and approvals for someone else", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        status: CONSENT_STATUS.INACTIVE,
        sourceAttachment: { title: "Legal guardian" },
      }),
      createConsent(createReference(theo), {
        status: CONSENT_STATUS.PROPOSED,
        sourceAttachment: { title: "Foster parent" },
      }),
      createConsent(createReference(stranger), {
        sourceAttachment: { title: "Parent of a minor" },
      }),
    ]);

    expect(summary.basis).toBe("Not recorded by the clinic");
    expect(summary.relationship).toBe("Relationship not recorded");
    expect(summary.accessEnd).toBe("No end date set");
    expect(summary.isLimited).toBe(false);
  });

  it("names the basis from the clinic's document when the clinic refers to one instead of attaching it", () => {
    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          sourceReference: { display: "Healthcare power of attorney" },
        }),
      ]).basis,
    ).toBe("Healthcare power of attorney");
  });

  it.each([
    [FAMILY_ROLE.PARENT, "Your child"],
    [FAMILY_ROLE.CHILD, "Your parent"],
    [FAMILY_ROLE.SIGNIFICANT_OTHER, "Your spouse or partner"],
  ])(
    "names the person by their relationship to the account owner, whose role is %o",
    (role, relationship) => {
      expect(
        summarizeOne([
          createConsent(createReference(theo), {
            provision: {
              type: CONSENT_PROVISION_TYPE.PERMIT,
              actor: [
                {
                  role: { coding: [role] },
                  reference: createReference(account),
                },
              ],
            },
          }),
        ]).relationship,
      ).toBe(relationship);
    },
  );

  it("names the relationship in the clinic's words when the role has another code, or no code", () => {
    const withRole = (role: Consent["provision"]) =>
      summarizeOne([createConsent(createReference(theo), { provision: role })])
        .relationship;

    expect(
      withRole({
        type: CONSENT_PROVISION_TYPE.PERMIT,
        actor: [
          {
            role: {
              coding: [
                {
                  system: CODE_SYSTEM.ROLE_CODE,
                  code: "GUARD",
                  display: "guardian",
                },
              ],
            },
            reference: createReference(account),
          },
        ],
      }),
    ).toBe("guardian");
    expect(
      withRole({
        type: CONSENT_PROVISION_TYPE.PERMIT,
        actor: [
          {
            role: { text: "Another adult" },
            reference: createReference(account),
          },
        ],
      }),
    ).toBe("Another adult");
  });

  it("reads the role of the account owner, not of another person the approval names", () => {
    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          provision: {
            type: CONSENT_PROVISION_TYPE.PERMIT,
            actor: [
              {
                role: { coding: [FAMILY_ROLE.SIGNIFICANT_OTHER] },
                reference: createReference(stranger),
              },
              {
                role: { coding: [FAMILY_ROLE.CHILD] },
                reference: createReference(account),
              },
            ],
          },
        }),
      ]).relationship,
    ).toBe("Your parent");
  });

  const withEnd = (end: string) =>
    summarizeOne([
      createConsent(createReference(theo), {
        provision: { type: CONSENT_PROVISION_TYPE.PERMIT, period: { end } },
      }),
    ]).accessEnd;

  it.each([
    ["2026-12-09", "Ends December 9, 2026"],
    ["2026-12-08", "Ends December 8, 2026"],
    ["2026-12-07", "Due for review: access was set to end December 7, 2026"],
    ["2027", "Ends 2027"],
    ["2026", "Ends 2026"],
    ["2025-06", "Due for review: access was set to end June 2025"],
  ])(
    "says when access set to end on %s ends, or that it is due for review once that day has passed on the patient's calendar",
    (end, accessEnd) => {
      showDatesInTimeZone("America/Chicago");

      expect(withEnd(end)).toBe(accessEnd);
    },
  );

  it.each([
    ["Pacific/Honolulu", "Ends December 8, 2026"],
    ["America/Los_Angeles", "Ends December 8, 2026"],
    ["America/Chicago", "Ends December 8, 2026"],
    ["Europe/London", "Ends December 8, 2026"],
    [
      "Pacific/Kiritimati",
      "Due for review: access was set to end December 8, 2026",
    ],
  ])(
    "reads an end on a calendar day by the calendar of a patient in %s, where it may already be the next day",
    (timeZone, accessEnd) => {
      showDatesInTimeZone(timeZone);

      expect(withEnd("2026-12-08")).toBe(accessEnd);
    },
  );

  it.each([
    ["Pacific/Honolulu", "December 8, 2026"],
    ["America/Los_Angeles", "December 8, 2026"],
    ["America/Chicago", "December 8, 2026"],
    ["Europe/London", "December 9, 2026"],
    ["Asia/Kolkata", "December 9, 2026"],
  ])(
    "reads an end with a time of day at its moment, and names its day on the calendar of a patient in %s",
    (timeZone, day) => {
      showDatesInTimeZone(timeZone);

      expect(withEnd("2026-12-09T03:00:00Z")).toBe(`Ends ${day}`);
      expect(withEnd("2026-12-08T14:00:00Z")).toBe(
        "Due for review: access was set to end December 8, 2026",
      );
    },
  );
});

describe("summarizeRequests", () => {
  const createRequest = (overrides: Partial<Consent> = {}) =>
    createConsent(
      { reference: "#person" },
      {
        status: CONSENT_STATUS.PROPOSED,
        contained: [
          {
            resourceType: RESOURCE_TYPE.PATIENT,
            id: "person",
            name: [{ given: ["Robert"], family: "Synthetic" }],
            birthDate: "1950-03-02",
          },
        ],
        provision: {
          type: CONSENT_PROVISION_TYPE.PERMIT,
          actor: [
            {
              role: { coding: [FAMILY_ROLE.CHILD] },
              reference: createReference(account),
            },
          ],
        },
        ...overrides,
      },
    );

  it("lists each request still waiting for the clinic, with the person as the account described them and the day it was sent", () => {
    showDatesInTimeZone("America/Chicago");
    const request = createRequest({ dateTime: "2026-12-08T03:30:00Z" });

    expect(summarizeRequests(account, [request])).toEqual([
      {
        identifier: request.id,
        name: "Robert Synthetic",
        relationship: "Your parent",
        sent: "Sent December 7, 2026",
      },
    ]);
  });

  it("leaves out approved, ended and declined requests", () => {
    expect(
      summarizeRequests(account, [
        createRequest({ status: CONSENT_STATUS.ACTIVE }),
        createRequest({ status: CONSENT_STATUS.INACTIVE }),
        createRequest({ status: CONSENT_STATUS.REJECTED }),
      ]),
    ).toEqual([]);
  });

  it("names the person from the reference when the request holds no description of them, and says nothing of a day it does not have", () => {
    expect(
      summarizeRequests(account, [
        createRequest({
          contained: undefined,
          patient: { ...createReference(theo), display: "Theo Synthetic" },
          dateTime: undefined,
        }),
        createRequest({
          contained: undefined,
          patient: { reference: "#person" },
        }),
      ]).map(({ name, sent }) => ({ name, sent })),
    ).toEqual([
      { name: "Theo Synthetic", sent: "" },
      { name: "Unnamed person", sent: expect.stringMatching(/^Sent /) },
    ]);
  });

  it("lists several requests by name in alphabetical order", () => {
    const named = (given: string) =>
      createRequest({
        contained: [
          {
            resourceType: RESOURCE_TYPE.PATIENT,
            id: "person",
            name: [{ given: [given], family: "Synthetic" }],
          },
        ],
      });

    expect(
      summarizeRequests(account, [
        named("Robert"),
        named("Ada"),
        named("Milo"),
      ]).map(({ name }) => name),
    ).toEqual(["Ada Synthetic", "Milo Synthetic", "Robert Synthetic"]);
  });
});
