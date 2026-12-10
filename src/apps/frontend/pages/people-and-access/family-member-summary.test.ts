import {
  createReference,
  getReferenceString,
  type WithId,
} from "@medplum/core";
import type { Consent, Patient } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import {
  ANOTHER_ADULT_ROLE,
  CODE_SYSTEM,
  CONSENT_CODING,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  HUMAN_NAME_USE,
  REFERENCE_HISTORY_SEGMENT,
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
    meta: { lastUpdated: "2026-10-20T14:00:00Z" },
    status: CONSENT_STATUS.ACTIVE,
    scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
    category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
    policyRule: { coding: [CONSENT_CODING.OPT_IN] },
    policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
    patient,
    dateTime: "2026-10-20T09:00:00-05:00",
    provision: {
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

  it("describes a record the clinic approved in full: the relationship, the basis, what the access covers and when it ends", () => {
    showDatesInTimeZone("America/Chicago");

    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
          sourceAttachment: { title: "Parent of a minor" },
          provision: {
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
      access: {
        coverage:
          "Covers their whole record, apart from records the clinic marks restricted or very restricted.",
        level: "full",
        status: "Full access",
      },
      accessEnd: "Ends April 17, 2037",
      basis: "Parent of a minor",
      name: "Theo Synthetic",
      patient: theo,
      relationship: "Your child",
    });
  });

  it("describes limited access by the limited policy the clinic recorded", () => {
    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          policy: [{ uri: FAMILY_ACCESS_POLICY.LIMITED }],
        }),
      ]).access,
    ).toEqual({
      coverage:
        "Covers their appointments and where their records come from, apart from appointments the clinic marks restricted or very restricted. Leaves out every other kind of record.",
      level: "limited",
      status: "Limited access",
    });
  });

  it.each([
    ["no approval", []],
    [
      "an approval with no policy",
      [createConsent(createReference(theo), { policy: undefined })],
    ],
    [
      "an approval with a policy the portal does not know",
      [
        createConsent(createReference(theo), {
          policy: [
            {
              uri: "https://fhir.pine-family-clinic.example/policies/guardian",
            },
          ],
        }),
      ],
    ],
    [
      "an approval whose policy address is a name every JavaScript object has",
      [
        createConsent(createReference(theo), {
          policy: [{ uri: "constructor" }],
        }),
      ],
    ],
    [
      "an approval that names both policies",
      [
        createConsent(createReference(theo), {
          policy: [
            { uri: FAMILY_ACCESS_POLICY.FULL },
            { uri: FAMILY_ACCESS_POLICY.LIMITED },
          ],
        }),
      ],
    ],
  ])(
    "says the clinic has not recorded the access when it finds %s, rather than calling it full",
    (_description, consents) => {
      expect(summarizeOne(consents).access).toEqual({
        coverage:
          "The clinic has not recorded what this access covers, so a page that shows nothing from their record may be one the access leaves out.",
        level: "unrecorded",
        status: "Access not recorded by the clinic",
      });
    },
  );

  it("reads the policy once when the clinic recorded it twice, and skips a policy with no address", () => {
    expect(
      summarizeOne([
        createConsent(createReference(theo), {
          policy: [
            { authority: "https://fhir.pine-family-clinic.example" },
            { uri: FAMILY_ACCESS_POLICY.LIMITED },
            { uri: FAMILY_ACCESS_POLICY.LIMITED },
          ],
        }),
      ]).access.level,
    ).toBe("limited");
  });

  it("uses the approval the clinic changed last, whatever day the request was sent", () => {
    const summary = summarizeOne([
      createConsent(createReference(theo), {
        dateTime: "2026-11-20T09:00:00-06:00",
        meta: { lastUpdated: "2026-11-21T10:00:00Z" },
        sourceAttachment: { title: "Legal guardian" },
      }),
      createConsent(createReference(theo), {
        dateTime: "2025-01-10T09:00:00-06:00",
        meta: { lastUpdated: "2026-12-01T10:00:00Z" },
        sourceAttachment: { title: "Parent of a minor" },
      }),
      createConsent(createReference(theo), {
        dateTime: "2026-12-05T09:00:00-06:00",
        meta: { lastUpdated: "2026-01-05T10:00:00Z" },
        sourceAttachment: { title: "Foster parent" },
      }),
    ]);

    expect(summary.basis).toBe("Parent of a minor");
  });

  it.each([
    ["a version", `${getReferenceString(theo)}/${REFERENCE_HISTORY_SEGMENT}/3`],
    [
      "the server's full address",
      `https://fhir.example-medplum.test/fhir/R4/${getReferenceString(theo)}`,
    ],
  ])(
    "matches an approval whose reference to the record carries %s",
    (_description, reference) => {
      expect(
        summarizeOne([
          createConsent(
            { reference },
            { sourceAttachment: { title: "Parent of a minor" } },
          ),
        ]).basis,
      ).toBe("Parent of a minor");
    },
  );

  it("does not match an approval about another kind of resource with the same identifier", () => {
    expect(
      summarizeOne([
        createConsent(
          { reference: `${RESOURCE_TYPE.PRACTITIONER}/${theo.id}` },
          { sourceAttachment: { title: "Parent of a minor" } },
        ),
      ]).basis,
    ).toBe("Not recorded by the clinic");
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
    expect(summary.access.level).toBe("unrecorded");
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
    {
      shape: "an attachment with only an address and a content type",
      source: {
        sourceAttachment: {
          url: "https://example.org/forms/synthetic-form.pdf",
          contentType: "application/pdf",
        },
      },
    },
    {
      shape: "a reference to a document with no display",
      source: {
        sourceReference: {
          reference: `${RESOURCE_TYPE.DOCUMENT_REFERENCE}/synthetic`,
        },
      },
    },
  ])(
    "says a document is on file with the clinic when the basis is $shape",
    ({ source }) => {
      expect(
        summarizeOne([createConsent(createReference(theo), source)]).basis,
      ).toBe("Document on file with the clinic");
    },
  );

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

  it("names the account owner's own role in the clinic's words when the role has another code, or no code, and keeps the portal's own Another adult", () => {
    const withRole = (role: Consent["provision"]) =>
      summarizeOne([createConsent(createReference(theo), { provision: role })])
        .relationship;

    expect(
      withRole({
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
    ).toBe("Your role: guardian");
    expect(
      withRole({
        actor: [
          {
            role: { text: "Legal guardian" },
            reference: createReference(account),
          },
        ],
      }),
    ).toBe("Your role: Legal guardian");
    expect(
      withRole({
        actor: [
          {
            role: ANOTHER_ADULT_ROLE,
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
        provision: { period: { end } },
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

  it("keeps the approval when the clinic later records a consent that refuses the account", () => {
    const approval = createConsent(createReference(robert), {
      sourceAttachment: { title: "Healthcare power of attorney" },
    });
    const refusal = createConsent(createReference(robert), {
      meta: { lastUpdated: "2026-11-02T14:00:00Z" },
      policy: undefined,
      sourceAttachment: { title: "Patient's wish" },
      provision: {
        type: CONSENT_PROVISION_TYPE.DENY,
        actor: [
          {
            role: { coding: [FAMILY_ROLE.CHILD] },
            reference: createReference(account),
          },
        ],
      },
    });

    const familyMember = summarizeOne([approval, refusal], robert);

    expect(familyMember.access.status).toBe("Full access");
    expect(familyMember.basis).toBe("Healthcare power of attorney");
  });

  it("keeps access that ends at this very moment, since a period includes its end", () => {
    showDatesInTimeZone("America/Chicago");

    expect(withEnd(NOW.toISOString())).toBe("Ends December 8, 2026");
    expect(withEnd(new Date(NOW.getTime() - 1).toISOString())).toBe(
      "Due for review: access was set to end December 8, 2026",
    );
  });
});

describe("summarizeRequests", () => {
  const PERSON = "person";
  const personReference = {
    reference: `${CONTAINED_REFERENCE_PREFIX}${PERSON}`,
  };

  const createRequest = (overrides: Partial<Consent> = {}) =>
    createConsent(personReference, {
      status: CONSENT_STATUS.PROPOSED,
      contained: [
        {
          resourceType: RESOURCE_TYPE.PATIENT,
          id: PERSON,
          name: [{ given: ["Robert"], family: "Synthetic" }],
          birthDate: "1950-03-02",
        },
      ],
      provision: {
        actor: [
          {
            role: { coding: [FAMILY_ROLE.CHILD] },
            reference: createReference(account),
          },
        ],
      },
      ...overrides,
    });

  const listedPatients = [account, theo];

  it("lists each request still waiting for the clinic, with the person as the account described them and the day it was sent", () => {
    showDatesInTimeZone("America/Chicago");
    const request = createRequest({ dateTime: "2026-12-08T03:30:00Z" });

    expect(summarizeRequests(account, listedPatients, [request], NOW)).toEqual([
      {
        identifier: request.id,
        isDeclined: false,
        name: "Robert Synthetic",
        relationship: "Your parent",
        sent: "Sent December 7, 2026",
      },
    ]);
  });

  it("lists a request the clinic declined as declined, so the account is told", () => {
    expect(
      summarizeRequests(
        account,
        listedPatients,
        [
          createRequest({
            status: CONSENT_STATUS.REJECTED,
            meta: { lastUpdated: "2026-11-10T15:00:00Z" },
          }),
        ],
        NOW,
      ).map(({ isDeclined, name }) => ({ isDeclined, name })),
    ).toEqual([{ isDeclined: true, name: "Robert Synthetic" }]);
  });

  it.each([
    ["exactly 30 days before", "2026-11-08T15:00:00Z", ["Robert Synthetic"]],
    ["more than 30 days before", "2026-11-08T14:59:59.999Z", []],
    ["at no recorded time", undefined, ["Robert Synthetic"]],
  ])(
    "lists a declined request the clinic last changed %s the page opened only while it is recent",
    (_description, lastUpdated, names) => {
      expect(
        summarizeRequests(
          account,
          listedPatients,
          [
            createRequest({
              status: CONSENT_STATUS.REJECTED,
              meta: lastUpdated ? { lastUpdated } : undefined,
            }),
          ],
          NOW,
        ).map(({ name }) => name),
      ).toEqual(names);
    },
  );

  it("keeps an approval on the page as waiting until the person's record opens, and leaves it out once it does", () => {
    const approval = createRequest({
      status: CONSENT_STATUS.ACTIVE,
      contained: undefined,
      patient: createReference(robert),
    });

    expect(
      summarizeRequests(account, listedPatients, [approval], NOW).map(
        ({ isDeclined, name, relationship }) => ({
          isDeclined,
          name,
          relationship,
        }),
      ),
    ).toEqual([
      {
        isDeclined: false,
        name: "Robert Synthetic",
        relationship: "Your parent",
      },
    ]);
    expect(
      summarizeRequests(account, [...listedPatients, robert], [approval], NOW),
    ).toEqual([]);
  });

  it("leaves out a consent that refuses the account access to a record it does not open", () => {
    const refusal = createRequest({
      status: CONSENT_STATUS.ACTIVE,
      contained: undefined,
      patient: createReference(robert),
      provision: {
        type: CONSENT_PROVISION_TYPE.DENY,
        actor: [
          {
            role: { coding: [FAMILY_ROLE.CHILD] },
            reference: createReference(account),
          },
        ],
      },
    });

    expect(summarizeRequests(account, listedPatients, [refusal], NOW)).toEqual(
      [],
    );
  });

  it.each([
    CONSENT_STATUS.DRAFT,
    CONSENT_STATUS.ENTERED_IN_ERROR,
    CONSENT_STATUS.INACTIVE,
  ])("leaves out a request whose status is %s", (status) => {
    expect(
      summarizeRequests(
        account,
        listedPatients,
        [createRequest({ status })],
        NOW,
      ),
    ).toEqual([]);
  });

  it("names the person from the reference when the request holds no description of them, and says nothing of a day it does not have", () => {
    expect(
      summarizeRequests(
        account,
        listedPatients,
        [
          createRequest({
            contained: undefined,
            patient: { ...createReference(theo), display: "Theo Synthetic" },
            dateTime: undefined,
          }),
          createRequest({
            contained: undefined,
            patient: personReference,
          }),
        ],
        NOW,
      ).map(({ name, sent }) => ({ name, sent })),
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
            id: PERSON,
            name: [{ given: [given], family: "Synthetic" }],
          },
        ],
      });

    expect(
      summarizeRequests(
        account,
        listedPatients,
        [named("Robert"), named("Ada"), named("Milo")],
        NOW,
      ).map(({ name }) => name),
    ).toEqual(["Ada Synthetic", "Milo Synthetic", "Robert Synthetic"]);
  });
});
