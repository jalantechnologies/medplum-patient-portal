import { createReference, formatSearchQuery, type WithId } from "@medplum/core";
import type { Bundle, Consent, Patient, Resource } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { ApplicationErrorBoundary } from "../../components";
import {
  APPOINTMENT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  CODE_SYSTEM,
  CONFIDENTIALITY,
  CONSENT_CODING,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  FAMILY_ROLE,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { KEY_CODE } from "../../test-key-code";
import {
  assertValidResource,
  createAppointment,
  DAY_IN_MILLISECONDS,
  interceptSearches,
  networkFailure,
  readSearchRequest,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import { showDatesInChicago } from "../../test-time-zone";

type User = ReturnType<typeof userEvent.setup>;

interface SearchAnswers {
  consentPages?: { consents: Consent[]; pageSize: number };
  failingConsentSearchCount?: number;
  failingPatientSearchCount?: number;
  openPatients: WithId<Patient>[];
}

const accountPatient = HomerSimpson as WithId<Patient>;

const createPatient = (identifier: string, given: string): WithId<Patient> => ({
  resourceType: RESOURCE_TYPE.PATIENT,
  id: identifier,
  name: [{ given: [given], family: "Synthetic" }],
});

const theo = createPatient("synthetic-theo", "Theo");
const robert = createPatient("synthetic-robert", "Robert");

const renderRoutes = (
  medplum: MockClient,
  path: string = routes.PEOPLE_AND_ACCESS,
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <ApplicationErrorBoundary>
        <AuthenticationProvider>
          <ApplicationRoutes router={router} />
        </AuthenticationProvider>
      </ApplicationErrorBoundary>
    </TestProviders>,
  );
  return router;
};

const answerPage = (
  medplum: MockClient,
  resourceType: typeof RESOURCE_TYPE.CONSENT | typeof RESOURCE_TYPE.PATIENT,
  query: Parameters<MockClient["search"]>[1],
  resources: Resource[],
  pageSize: number,
): Bundle => {
  const searchRequest = readSearchRequest(medplum, resourceType, query);
  const offset = searchRequest.offset ?? 0;
  const nextOffset = offset + pageSize;
  const nextPage = medplum.fhirSearchUrl(
    resourceType,
    formatSearchQuery({ ...searchRequest, offset: nextOffset }),
  );
  return {
    resourceType: RESOURCE_TYPE.BUNDLE,
    type: BUNDLE_TYPE.SEARCHSET,
    entry: resources
      .slice(offset, nextOffset)
      .map((resource) => ({ resource })),
    link:
      nextOffset < resources.length
        ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: nextPage.toString() }]
        : [],
  };
};

const answerSearches = (medplum: MockClient, answers: SearchAnswers) => {
  let consentSearchCount = 0;
  let patientSearchCount = 0;
  return interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType === RESOURCE_TYPE.PATIENT) {
      patientSearchCount += 1;
      if (patientSearchCount <= (answers.failingPatientSearchCount ?? 0)) {
        throw networkFailure();
      }
      return answerPage(
        medplum,
        RESOURCE_TYPE.PATIENT,
        query,
        answers.openPatients,
        100,
      );
    }
    if (resourceType === RESOURCE_TYPE.CONSENT) {
      consentSearchCount += 1;
      if (consentSearchCount <= (answers.failingConsentSearchCount ?? 0)) {
        throw networkFailure();
      }
      if (answers.consentPages) {
        return answerPage(
          medplum,
          RESOURCE_TYPE.CONSENT,
          query,
          answers.consentPages.consents,
          answers.consentPages.pageSize,
        );
      }
    }
    return search();
  });
};

const createApproval = (
  medplum: MockClient,
  patient: WithId<Patient>,
  overrides: Partial<Consent> = {},
) =>
  medplum.createResource<Consent>(
    assertValidResource({
      resourceType: RESOURCE_TYPE.CONSENT,
      status: CONSENT_STATUS.ACTIVE,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      patient: createReference(patient),
      dateTime: "2026-10-20T09:00:00-05:00",
      sourceAttachment: { title: "Parent of a minor" },
      provision: {
        type: CONSENT_PROVISION_TYPE.PERMIT,
        period: { start: "2026-10-20", end: "2037-04-17" },
        actor: [
          {
            role: { coding: [FAMILY_ROLE.PARENT] },
            reference: createReference(accountPatient),
          },
        ],
      },
      ...overrides,
    }),
  );

const limitedProvision = (end: string): Consent["provision"] => ({
  type: CONSENT_PROVISION_TYPE.PERMIT,
  period: { end },
  class: [
    { system: CODE_SYSTEM.RESOURCE_TYPE, code: RESOURCE_TYPE.APPOINTMENT },
  ],
  actor: [
    {
      role: { coding: [FAMILY_ROLE.CHILD] },
      reference: createReference(accountPatient),
    },
  ],
  provision: [
    {
      type: CONSENT_PROVISION_TYPE.DENY,
      securityLabel: [CONFIDENTIALITY.RESTRICTED],
    },
  ],
});

const getSwitcherOptionNames = async (user: User) => {
  await user.click(await screen.findByTestId("patient-switcher"));
  const names = (await screen.findAllByTestId(/^patient-option-/)).map(
    ({ textContent }) => textContent,
  );
  await user.keyboard("{Escape}");
  return names;
};

const findFamilyMember = async (name: string) => {
  const familyMembers = await screen.findAllByTestId("family-member");
  const familyMember = familyMembers.find((card) =>
    within(card)
      .getByTestId("family-member-name")
      .textContent?.startsWith(name),
  );
  if (!familyMember) {
    throw new Error(`No family member named ${name}`);
  }
  return familyMember;
};

const fillRequest = async (
  user: User,
  {
    birthDate,
    firstName,
    lastName,
  }: { birthDate: string; firstName: string; lastName: string },
) => {
  await user.type(screen.getByTestId("family-care-first-name"), firstName);
  await user.type(screen.getByTestId("family-care-last-name"), lastName);
  await user.type(screen.getByTestId("family-care-birth-date"), birthDate);
};

const listConsents = (medplum: MockClient) =>
  medplum.searchResources(RESOURCE_TYPE.CONSENT, {
    [SEARCH_PARAMETER.ACTOR]: `Patient/${accountPatient.id}`,
  });

describe("People & access", () => {
  it("opens from the sidebar and says the account owner, the patient and the people helping with care are kept separate", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum, routes.HOME);

    const link = (await screen.findAllByTestId("navigation-link")).find(
      ({ textContent }) => textContent === "People & access",
    );
    expect(link).toBeDefined();
    await user.click(link as HTMLElement);

    expect(
      await screen.findByTestId("people-and-access-title"),
    ).toHaveTextContent(/^People & access$/);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "People & access",
    );
    expect(
      screen.getByTestId("people-and-access-description"),
    ).toHaveTextContent(
      "The account owner, the patient, and the people helping with care are kept separate.",
    );
    expect(
      screen.getByTestId("people-and-access-record-owner"),
    ).toHaveTextContent(/^Your record · Homer Simpson$/);
  });

  it("shows the account owner's card with their name, their own access and full access", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum);

    const card = await screen.findByTestId("account-owner");
    expect(within(card).getByTestId("account-owner-name")).toHaveTextContent(
      /^Homer Simpson$/,
    );
    expect(within(card).getByTestId("account-owner-access")).toHaveTextContent(
      /^Account owner · Access to your own record$/,
    );
    expect(
      within(card).getByTestId("account-owner-access-level"),
    ).toHaveTextContent(/^Full access$/);
  });

  it("explains how to ask for access when the account opens no one else's record and has no request waiting", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum);

    expect(await screen.findByTestId("family-members-empty")).toHaveTextContent(
      "No family member's record opens from this account yet. To help with a child's, a parent's or a spouse's or partner's care, choose \"Manage family care\" and say who the person is. The clinic checks your identity and your authority before their record opens here.",
    );
    expect(screen.queryByTestId("family-member")).not.toBeInTheDocument();
  });

  it("shows the records list as loading until both answers arrive", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    interceptSearches(medplum, async (search, resourceType, query) => {
      if (resourceType === RESOURCE_TYPE.CONSENT) {
        await released;
      }
      if (resourceType === RESOURCE_TYPE.PATIENT) {
        return answerPage(
          medplum,
          RESOURCE_TYPE.PATIENT,
          query,
          [accountPatient],
          100,
        );
      }
      return search();
    });
    renderRoutes(medplum);

    expect(
      await screen.findByTestId("family-members-loading"),
    ).toHaveTextContent("Loading…");
    release();
    expect(
      await screen.findByTestId("family-members-empty"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("family-members-loading"),
    ).not.toBeInTheDocument();
  });

  it("lists each record the account opens with the person's name and relationship, the basis, what the access covers and leaves out, and when it ends", async () => {
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    const unrecorded = createPatient("synthetic-ada", "Ada");
    await createApproval(medplum, theo);
    await createApproval(medplum, robert, {
      sourceAttachment: { title: "Healthcare power of attorney" },
      provision: limitedProvision("2026-11-30"),
    });
    answerSearches(medplum, {
      openPatients: [accountPatient, theo, robert, unrecorded],
    });
    renderRoutes(medplum);

    const names = (await screen.findAllByTestId("family-member-name")).map(
      ({ textContent }) => textContent,
    );
    expect(names).toEqual([
      "Ada Synthetic · Relationship not recorded",
      "Robert Synthetic · Your parent",
      "Theo Synthetic · Your child",
    ]);

    const theoCard = await findFamilyMember("Theo Synthetic");
    expect(
      within(theoCard).getByTestId("family-member-status"),
    ).toHaveTextContent(/^Full access$/);
    expect(
      within(theoCard).getByTestId("family-member-basis"),
    ).toHaveTextContent(/^Basis: Parent of a minor$/);
    expect(
      within(theoCard).getByTestId("family-member-coverage"),
    ).toHaveTextContent(
      /^Covers their whole record\. Leaves out nothing the clinic has listed\.$/,
    );
    expect(
      within(theoCard).getByTestId("family-member-access-end"),
    ).toHaveTextContent(/^Ends April 17, 2037$/);

    const robertCard = await findFamilyMember("Robert Synthetic");
    expect(
      within(robertCard).getByTestId("family-member-status"),
    ).toHaveTextContent(/^Limited access$/);
    expect(
      within(robertCard).getByTestId("family-member-basis"),
    ).toHaveTextContent(/^Basis: Healthcare power of attorney$/);
    expect(
      within(robertCard).getByTestId("family-member-coverage"),
    ).toHaveTextContent(
      /^Covers appointments\. Leaves out records marked restricted\.$/,
    );
    expect(
      within(robertCard).getByTestId("family-member-access-end"),
    ).toHaveTextContent(
      /^Due for review: access was set to end November 30, 2026$/,
    );

    const adaCard = await findFamilyMember("Ada Synthetic");
    expect(
      within(adaCard).getByTestId("family-member-basis"),
    ).toHaveTextContent(/^Basis: Not recorded by the clinic$/);
    expect(
      within(adaCard).getByTestId("family-member-access-end"),
    ).toHaveTextContent(/^No end date set$/);
  });

  it("opens a family member's record from its card, switching the header to it and showing its Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    answerSearches(medplum, { openPatients: [accountPatient, theo] });
    const router = renderRoutes(medplum);

    const openRecord = within(
      await findFamilyMember("Theo Synthetic"),
    ).getByTestId("family-member-open-record");
    expect(openRecord).toHaveAccessibleName("Open record: Theo Synthetic");
    await user.click(openRecord);

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );
    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Theo Synthetic · Record you manage. Patient record",
    );
  });

  it("lists the records from every page of each answer", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const consents = [
      await createApproval(medplum, theo, {
        sourceAttachment: { title: "Parent of a minor" },
      }),
      await createApproval(medplum, robert, {
        sourceAttachment: { title: "Healthcare power of attorney" },
      }),
    ];
    const search = answerSearches(medplum, {
      openPatients: [accountPatient, theo, robert],
      consentPages: { consents, pageSize: 1 },
    });
    renderRoutes(medplum);

    expect(
      within(await findFamilyMember("Theo Synthetic")).getByTestId(
        "family-member-basis",
      ),
    ).toHaveTextContent("Parent of a minor");
    expect(
      within(await findFamilyMember("Robert Synthetic")).getByTestId(
        "family-member-basis",
      ),
    ).toHaveTextContent("Healthcare power of attorney");
    expect(
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONSENT,
      ),
    ).toHaveLength(2);
  });

  describe("Manage family care", () => {
    const openDialog = async (user: User) => {
      await user.click(await screen.findByTestId("manage-family-care"));
      return screen.findByTestId("family-care-dialog");
    };

    it("asks who the person is and explains what access depends on, that an adult controls their own record and that the clinic checks first", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      renderRoutes(medplum);

      const dialog = await openDialog(user);

      expect(dialog).toHaveAccessibleName("Manage family care");
      expect(
        within(dialog).getByTestId("family-care-authority"),
      ).toHaveTextContent(
        "Access depends on legal authority, state law, the person's age and the kind of information. An adult controls permission to their own record. The clinic checks your identity and your authority first, and no record opens until it approves.",
      );
      const relationship = within(dialog).getByRole("radiogroup", {
        name: "Who is the person?",
      });
      expect(
        within(relationship)
          .getAllByRole("radio")
          .map((radio) => radio.closest("label")?.textContent),
      ).toEqual([
        "A child",
        "A parent",
        "A spouse or partner",
        "Another adult",
      ]);
      expect(
        within(dialog).getByLabelText("Their first name"),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByLabelText("Their last name"),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByLabelText("Their date of birth"),
      ).toBeInTheDocument();
    });

    it("says what is missing and sends nothing", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      const createResource = vi.spyOn(medplum, "createResource");
      renderRoutes(medplum);

      await openDialog(user);
      await user.click(screen.getByTestId("family-care-send"));

      expect(
        await screen.findByTestId("family-care-relationship-error"),
      ).toHaveTextContent("Choose who the person is");
      expect(
        screen.getByTestId("family-care-first-name-error"),
      ).toHaveTextContent("Enter their first name");
      expect(
        screen.getByTestId("family-care-last-name-error"),
      ).toHaveTextContent("Enter their last name");
      expect(
        screen.getByTestId("family-care-birth-date-error"),
      ).toHaveTextContent("Enter their date of birth");
      expect(createResource).not.toHaveBeenCalled();
    });

    it("refuses a date of birth in the future, and names that are only spaces", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      const createResource = vi.spyOn(medplum, "createResource");
      renderRoutes(medplum);

      await openDialog(user);
      await user.click(screen.getByTestId("family-care-relationship-parent"));
      const tomorrow = new Date(Date.now() + DAY_IN_MILLISECONDS);
      await fillRequest(user, {
        firstName: "   ",
        lastName: "Synthetic",
        birthDate: [
          String(tomorrow.getFullYear()),
          String(tomorrow.getMonth() + 1).padStart(2, "0"),
          String(tomorrow.getDate()).padStart(2, "0"),
        ].join("-"),
      });
      await user.click(screen.getByTestId("family-care-send"));

      expect(
        await screen.findByTestId("family-care-birth-date-error"),
      ).toHaveTextContent("Enter a date of birth that is not in the future");
      expect(
        screen.getByTestId("family-care-first-name-error"),
      ).toHaveTextContent("Enter their first name");
      expect(createResource).not.toHaveBeenCalled();
    });

    it.each([
      ["child", FAMILY_ROLE.PARENT, "Your child"],
      ["parent", FAMILY_ROLE.CHILD, "Your parent"],
      [
        "spouse-or-partner",
        FAMILY_ROLE.SIGNIFICANT_OTHER,
        "Your spouse or partner",
      ],
    ] as const)(
      "sends a request for %s to the clinic as a proposed consent naming the account owner, shows it as waiting for review, and opens no record",
      async (relationship, role, relationshipWords) => {
        const user = userEvent.setup();
        const medplum = new MockClient({ profile: HomerSimpson });
        answerSearches(medplum, { openPatients: [accountPatient] });
        renderRoutes(medplum);

        await openDialog(user);
        await user.click(
          screen.getByTestId(`family-care-relationship-${relationship}`),
        );
        await fillRequest(user, {
          firstName: " Robert ",
          lastName: "Synthetic",
          birthDate: "1950-03-02",
        });
        await user.click(screen.getByTestId("family-care-send"));

        await waitFor(() =>
          expect(
            screen.queryByTestId("family-care-dialog"),
          ).not.toBeInTheDocument(),
        );
        const consents = await listConsents(medplum);
        expect(consents).toHaveLength(1);
        const [request] = consents;
        expect(assertValidResource(request)).toMatchObject({
          status: CONSENT_STATUS.PROPOSED,
          scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
          category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
          policyRule: { coding: [CONSENT_CODING.OPT_IN] },
          patient: { reference: "#person" },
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
                role: { coding: [role] },
                reference: { reference: `Patient/${accountPatient.id}` },
              },
            ],
          },
        });
        expect(Date.now() - Date.parse(request.dateTime ?? "")).toBeLessThan(
          DAY_IN_MILLISECONDS,
        );

        expect(
          await screen.findByTestId("family-care-request-sent-message"),
        ).toHaveTextContent(
          "Your request was sent. The clinic reviews it before any record opens.",
        );
        expect(
          screen.getByTestId("family-care-request-status-message"),
        ).toHaveAttribute("role", "status");
        const waiting = await screen.findByTestId("family-care-request");
        expect(
          within(waiting).getByTestId("family-care-request-name"),
        ).toHaveTextContent(`Robert Synthetic · ${relationshipWords}`);
        expect(
          within(waiting).getByTestId("family-care-request-status"),
        ).toHaveTextContent("Waiting for review");
        expect(
          within(waiting).getByTestId("family-care-request-sent"),
        ).toHaveTextContent(/^Sent /);
        expect(screen.queryByTestId("family-member")).not.toBeInTheDocument();
        expect(await getSwitcherOptionNames(user)).toEqual([
          "Homer Simpson · My record",
        ]);
      },
    );

    it("sends a request for another adult with that relationship in words", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      renderRoutes(medplum);

      await openDialog(user);
      await user.click(
        screen.getByTestId("family-care-relationship-another-adult"),
      );
      await fillRequest(user, {
        firstName: "Ada",
        lastName: "Synthetic",
        birthDate: "1961-07-09",
      });
      await user.click(screen.getByTestId("family-care-send"));

      expect(
        within(await screen.findByTestId("family-care-request")).getByTestId(
          "family-care-request-name",
        ),
      ).toHaveTextContent("Ada Synthetic · Another adult");
      const [request] = await listConsents(medplum);
      expect(request.provision?.actor?.[0].role).toEqual({
        text: "Another adult",
      });
    });

    it("keeps the dialog and what was typed when the request cannot be sent, and says why", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      vi.spyOn(medplum, "createResource").mockRejectedValueOnce(
        networkFailure(),
      );
      renderRoutes(medplum);

      await openDialog(user);
      await user.click(screen.getByTestId("family-care-relationship-child"));
      await fillRequest(user, {
        firstName: "Milo",
        lastName: "Synthetic",
        birthDate: "2018-05-01",
      });
      await user.click(screen.getByTestId("family-care-send"));

      const error = await screen.findByTestId("family-care-error");
      expect(error).toHaveAttribute("role", "alert");
      expect(error).toHaveTextContent(
        "Something went wrong. Please try again.",
      );
      expect(screen.getByTestId("family-care-first-name")).toHaveValue("Milo");
      expect(
        screen.queryByTestId("family-care-request"),
      ).not.toBeInTheDocument();

      await user.click(screen.getByTestId("family-care-send"));
      expect(
        await screen.findByTestId("family-care-request-sent-message"),
      ).toBeInTheDocument();
      expect(await listConsents(medplum)).toHaveLength(1);
    });

    it("closes without sending on Cancel or Escape, and opens empty again", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      const createResource = vi.spyOn(medplum, "createResource");
      renderRoutes(medplum);

      await openDialog(user);
      await user.type(screen.getByTestId("family-care-first-name"), "Milo");
      await user.click(screen.getByTestId("family-care-cancel"));
      await waitFor(() =>
        expect(
          screen.queryByTestId("family-care-dialog"),
        ).not.toBeInTheDocument(),
      );

      await openDialog(user);
      expect(screen.getByTestId("family-care-first-name")).toHaveValue("");
      await user.keyboard("{Escape}");
      await waitFor(() =>
        expect(
          screen.queryByTestId("family-care-dialog"),
        ).not.toBeInTheDocument(),
      );
      expect(createResource).not.toHaveBeenCalled();
    });

    it("can be filled in and sent with the keyboard alone", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      renderRoutes(medplum);

      (await screen.findByTestId("manage-family-care")).focus();
      await user.keyboard("{Enter}");
      await screen.findByTestId("family-care-dialog");
      screen.getByTestId("family-care-relationship-child").focus();
      await user.keyboard(" ");
      await user.tab();
      await user.keyboard("Milo");
      await user.tab();
      await user.keyboard("Synthetic");
      await user.tab();
      await user.keyboard("2018-05-01");
      await user.keyboard("{Enter}");

      expect(
        within(await screen.findByTestId("family-care-request")).getByTestId(
          "family-care-request-name",
        ),
      ).toHaveTextContent("Milo Synthetic · Your child");
    });
  });

  it("shows a family member on the page and in the switcher once the clinic approves, and removes them from both once the clinic ends access", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const answers: SearchAnswers = { openPatients: [accountPatient] };
    answerSearches(medplum, answers);
    const router = renderRoutes(medplum);
    expect(
      await screen.findByTestId("family-members-empty"),
    ).toBeInTheDocument();

    await createApproval(medplum, theo);
    answers.openPatients = [accountPatient, theo];
    await act(() => router.navigate(routes.HOME));
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    expect(await findFamilyMember("Theo Synthetic")).toBeInTheDocument();
    expect(await getSwitcherOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Theo Synthetic · Record you manage",
    ]);

    answers.openPatients = [accountPatient];
    await act(() => router.navigate(routes.HOME));
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    expect(
      await screen.findByTestId("family-members-empty"),
    ).toBeInTheDocument();
    expect(await getSwitcherOptionNames(user)).toEqual([
      "Homer Simpson · My record",
    ]);
  });

  it.each([
    ["the records it can open", { failingPatientSearchCount: 2 }],
    ["what the clinic approved", { failingConsentSearchCount: 1 }],
  ])(
    "says when %s cannot be loaded, and loads them when the patient tries again",
    async (_, failures) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, theo);
      answerSearches(medplum, {
        openPatients: [accountPatient, theo],
        ...failures,
      });
      renderRoutes(medplum);

      const error = await screen.findByTestId("family-members-error");
      expect(error).toHaveAttribute("role", "alert");
      expect(error).toHaveTextContent(
        "Could not load the records this account can open.",
      );

      await user.click(
        within(error).getByRole("button", { name: "Try again" }),
      );

      expect(await findFamilyMember("Theo Synthetic")).toBeInTheDocument();
      expect(
        screen.queryByTestId("family-members-error"),
      ).not.toBeInTheDocument();
    },
  );

  it("explains the three access rules, each opening by keyboard", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum);

    expect(
      await screen.findByRole("heading", { level: 2, name: "Access rules" }),
    ).toBeInTheDocument();
    const rules = [
      [
        "booking-help",
        "Help with booking does not give access to the record",
        "without seeing any health information",
      ],
      [
        "adult-permission",
        "An adult controls permission to their own record",
        "needs the adult's own permission, or legal authority",
      ],
      [
        "minor-context",
        "A child's access depends on context",
        "There is no single age at which this changes everywhere.",
      ],
    ];
    for (const [key, title, text] of rules) {
      const header = screen.getByTestId(`access-rule-${key}`);
      expect(header).toHaveTextContent(title);
      expect(header).toHaveAttribute("aria-expanded", "false");
      expect(header).toHaveAttribute("tabindex", "0");
      fireEvent.keyDown(header, { key: "Enter", keyCode: KEY_CODE.ENTER });
      expect(header).toHaveAttribute("aria-expanded", "true");
      expect(
        await screen.findByTestId(`access-rule-${key}-text`),
      ).toHaveTextContent(text);
    }
  });

  describe("on a record opened with limited access", () => {
    const openRecordFromPage = async (user: User, name: string) => {
      await user.click(
        within(await findFamilyMember(name)).getByTestId(
          "family-member-open-record",
        ),
      );
      await screen.findByTestId("home-record-owner");
    };

    it("says on every page what the access covers and leaves out", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        provision: limitedProvision("2030-01-01"),
      });
      await createAppointment(
        medplum,
        APPOINTMENT_STATUS.BOOKED,
        new Date(Date.now() + DAY_IN_MILLISECONDS),
        {
          participant: [{ actor: createReference(robert), status: "accepted" }],
        },
      );
      answerSearches(medplum, { openPatients: [accountPatient, robert] });
      const router = renderRoutes(medplum);

      await openRecordFromPage(user, "Robert Synthetic");

      for (const path of [
        routes.HOME,
        routes.APPOINTMENTS,
        routes.CARE_PLANS,
      ]) {
        await act(() => router.navigate(path));
        expect(
          await screen.findByTestId("limited-access-notice"),
        ).toHaveTextContent(
          "Your access to Robert Synthetic's record covers appointments and leaves out records marked restricted. Other pages show nothing from it.",
        );
      }
    });

    it("shows no notice on a record opened with full access, or on the account's own record", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, theo);
      answerSearches(medplum, { openPatients: [accountPatient, theo] });
      const router = renderRoutes(medplum);

      expect(
        screen.queryByTestId("limited-access-notice"),
      ).not.toBeInTheDocument();
      await openRecordFromPage(user, "Theo Synthetic");
      await act(() => router.navigate(routes.APPOINTMENTS));
      await screen.findByTestId("appointments-record-owner");

      expect(
        screen.queryByTestId("limited-access-notice"),
      ).not.toBeInTheDocument();
    });

    it("says when what the access covers cannot be loaded", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        provision: limitedProvision("2030-01-01"),
      });
      const answers: SearchAnswers = { openPatients: [accountPatient, robert] };
      answerSearches(medplum, answers);
      renderRoutes(medplum);
      await findFamilyMember("Robert Synthetic");
      answers.failingConsentSearchCount = Number.POSITIVE_INFINITY;

      await openRecordFromPage(user, "Robert Synthetic");

      expect(
        await screen.findByTestId("limited-access-notice"),
      ).toHaveTextContent(
        "Could not load what your access to Robert Synthetic's record covers.",
      );
    });
  });
});
