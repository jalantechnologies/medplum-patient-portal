import {
  createReference,
  formatSearchQuery,
  getReferenceString,
  type WithId,
} from "@medplum/core";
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
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { ApplicationErrorBoundary } from "../../components";
import {
  ANOTHER_ADULT_ROLE,
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  CODE_SYSTEM,
  CONSENT_CODING,
  CONSENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  FAMILY_ACCESS_POLICY,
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
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";

type User = ReturnType<typeof userEvent.setup>;

interface SearchAnswers {
  consentPages?: { consents: Consent[]; pageSize: number };
  failingConsentSearchCount?: number;
  failingPatientSearchCount?: number;
  heldConsentSearch?: Promise<void>;
  isPatientSearchFailing?: boolean;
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
      if (
        answers.isPatientSearchFailing ||
        patientSearchCount <= (answers.failingPatientSearchCount ?? 0)
      ) {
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
      if (answers.heldConsentSearch) {
        await answers.heldConsentSearch;
      }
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
      policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
      patient: createReference(patient),
      dateTime: "2026-10-20T09:00:00-05:00",
      sourceAttachment: { title: "Parent of a minor" },
      provision: {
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

const limitedApproval = (
  end: string,
  accountOwner: WithId<Patient> = accountPatient,
): Partial<Consent> => ({
  policy: [{ uri: FAMILY_ACCESS_POLICY.LIMITED }],
  provision: {
    period: { end },
    actor: [
      {
        role: { coding: [FAMILY_ROLE.CHILD] },
        reference: createReference(accountOwner),
      },
    ],
  },
});

const createHeldAnswer = () => {
  let release = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

const openFamilyMemberRecord = async (user: User, name: string) => {
  await user.click(
    within(await findFamilyMember(name)).getByTestId(
      "family-member-open-record",
    ),
  );
  expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
    `Record you manage · ${name}`,
  );
};

const REQUESTED_PERSON = "person";

const requestedPersonReference = {
  reference: `${CONTAINED_REFERENCE_PREFIX}${REQUESTED_PERSON}`,
};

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
      .getByTestId("family-member-title")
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
  for (const [testIdentifier, value] of [
    ["family-care-first-name", firstName],
    ["family-care-last-name", lastName],
    ["family-care-birth-date", birthDate],
  ]) {
    await user.click(screen.getByTestId(testIdentifier));
    await user.paste(value);
  }
};

const listConsents = (medplum: MockClient) =>
  medplum.searchResources(RESOURCE_TYPE.CONSENT, {
    [SEARCH_PARAMETER.ACTOR]: getReferenceString(accountPatient),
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
      screen.getByTestId("people-and-access-account-owner"),
    ).toHaveTextContent(/^Your account · Homer Simpson$/);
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

  it("names an account owner with no name on record Unnamed person", async () => {
    const namelessAccount = { ...accountPatient, name: undefined };
    const medplum = new MockClient({ profile: namelessAccount });
    answerSearches(medplum, { openPatients: [namelessAccount] });
    renderRoutes(medplum);

    const card = await screen.findByTestId("account-owner");
    expect(within(card).getByTestId("account-owner-name")).toHaveTextContent(
      /^Unnamed person$/,
    );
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

  it("asks Medplum once for the records the account can open when the page is opened directly", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = answerSearches(medplum, {
      openPatients: [accountPatient, theo],
    });
    renderRoutes(medplum);

    await findFamilyMember("Theo Synthetic");

    expect(
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.PATIENT,
      ),
    ).toHaveLength(1);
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

  it("lists each record the account opens with the person's name and relationship, the basis, what the access covers, and when it ends", async () => {
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    const unrecorded = createPatient("synthetic-ada", "Ada");
    await createApproval(medplum, theo);
    await createApproval(medplum, robert, {
      sourceAttachment: { title: "Healthcare power of attorney" },
      ...limitedApproval("2026-11-30"),
    });
    answerSearches(medplum, {
      openPatients: [accountPatient, theo, robert, unrecorded],
    });
    renderRoutes(medplum);

    const names = (await screen.findAllByTestId("family-member-title")).map(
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
      /^Covers their whole record, apart from records the clinic marks restricted or very restricted\.$/,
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
      /^Covers their appointments and where their records come from, apart from appointments the clinic marks restricted or very restricted\. Leaves out every other kind of record\.$/,
    );
    expect(
      within(robertCard).getByTestId("family-member-access-end"),
    ).toHaveTextContent(
      /^Due for review: access was set to end November 30, 2026$/,
    );

    const adaCard = await findFamilyMember("Ada Synthetic");
    expect(
      within(adaCard).getByTestId("family-member-status"),
    ).toHaveTextContent(/^Access not recorded by the clinic$/);
    expect(
      within(adaCard).getByTestId("family-member-coverage"),
    ).toHaveTextContent(
      /^The clinic has not recorded what this access covers, so a page that shows nothing from their record may be one the access leaves out\.$/,
    );
    expect(
      within(adaCard).getByTestId("family-member-basis"),
    ).toHaveTextContent(/^Basis: Not recorded by the clinic$/);
    expect(
      within(adaCard).getByTestId("family-member-access-end"),
    ).toHaveTextContent(/^No end date set$/);
  });

  it("opens a family member's record from its card, switching the header to it and showing its Home with focus on its heading, then marks it as the open record on this page, which still names the account owner", async () => {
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
    await waitFor(() =>
      expect(screen.getByTestId("home-greeting")).toHaveFocus(),
    );

    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));
    const theoCard = await findFamilyMember("Theo Synthetic");
    expect(
      screen.getByTestId("people-and-access-account-owner"),
    ).toHaveTextContent(/^Your account · Homer Simpson$/);
    expect(
      within(theoCard).getByTestId("family-member-open"),
    ).toHaveTextContent(/^Open now$/);
    expect(
      within(theoCard).queryByTestId("family-member-open-record"),
    ).not.toBeInTheDocument();
  });

  it("does not build this page again under the family member's record while their Home opens, so it asks Medplum for nothing more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    const search = answerSearches(medplum, {
      openPatients: [accountPatient, theo],
    });
    renderRoutes(medplum);
    const openRecord = within(
      await findFamilyMember("Theo Synthetic"),
    ).getByTestId("family-member-open-record");
    const countConsentSearches = () =>
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONSENT,
      ).length;
    const consentSearchCount = countConsentSearches();

    await user.click(openRecord);

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );
    await screen.findByTestId("active-care-plans");
    expect(countConsentSearches()).toBe(consentSearchCount + 1);
  });

  it("tells the account when the clinic declines a request, and to contact the clinic", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await medplum.createResource<Consent>(
      assertValidResource({
        resourceType: RESOURCE_TYPE.CONSENT,
        status: CONSENT_STATUS.REJECTED,
        scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
        category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
        policyRule: { coding: [CONSENT_CODING.OPT_IN] },
        contained: [
          {
            resourceType: RESOURCE_TYPE.PATIENT,
            id: REQUESTED_PERSON,
            name: [{ given: ["Ada"], family: "Synthetic" }],
          },
        ],
        patient: requestedPersonReference,
        provision: {
          actor: [
            {
              role: ANOTHER_ADULT_ROLE,
              reference: createReference(accountPatient),
            },
          ],
        },
      }),
    );
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum);

    const declined = await screen.findByTestId("family-care-request");
    expect(
      within(declined).getByTestId("family-care-request-title"),
    ).toHaveTextContent(/^Ada Synthetic · Another adult$/);
    expect(
      within(declined).getByTestId("family-care-request-status"),
    ).toHaveTextContent(/^Not approved$/);
    expect(
      within(declined).getByTestId("family-care-request-detail"),
    ).toHaveTextContent(
      /^The clinic did not approve this request, so no record opens. Contact the clinic to ask why or to ask again.$/,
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
        within(dialog).getByTestId("family-care-first-name"),
      ).toHaveAccessibleName("Their first name");
      expect(
        within(dialog).getByTestId("family-care-last-name"),
      ).toHaveAccessibleName("Their last name");
      expect(
        within(dialog).getByTestId("family-care-birth-date"),
      ).toHaveAccessibleName("Their date of birth");
    });

    it("says what is missing, moves focus to the first answer missing, and sends nothing", async () => {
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
      expect(
        screen.getByTestId("family-care-relationship-child"),
      ).toHaveFocus();
      expect(createResource).not.toHaveBeenCalled();
    });

    it("opens empty again after a request is sent, so the next request starts afresh", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      renderRoutes(medplum);
      await openDialog(user);
      await user.click(screen.getByTestId("family-care-relationship-parent"));
      await fillRequest(user, {
        firstName: "Robert",
        lastName: "Synthetic",
        birthDate: "1950-03-02",
      });
      await user.click(screen.getByTestId("family-care-send"));
      await waitFor(() =>
        expect(
          screen.queryByTestId("family-care-dialog"),
        ).not.toBeInTheDocument(),
      );

      await openDialog(user);

      expect(
        screen.getByTestId("family-care-relationship-parent"),
      ).not.toBeChecked();
      for (const testIdentifier of [
        "family-care-first-name",
        "family-care-last-name",
        "family-care-birth-date",
      ]) {
        expect(screen.getByTestId(testIdentifier)).toHaveValue("");
      }
    });

    it.each([
      ["Pacific/Kiritimati", "2026-03-11"],
      ["Asia/Tokyo", "2026-03-11"],
      ["Europe/London", "2026-03-10"],
      ["America/Chicago", "2026-03-10"],
      ["Pacific/Honolulu", "2026-03-10"],
    ])(
      "accepts today's date in %s, %s, as a date of birth, by the patient's own calendar",
      async (timeZone, today) => {
        showDatesInTimeZone(timeZone);
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-03-10T23:30:00Z"));
        onTestFinished(() => {
          vi.useRealTimers();
        });
        const user = userEvent.setup();
        const medplum = new MockClient({ profile: HomerSimpson });
        answerSearches(medplum, { openPatients: [accountPatient] });
        renderRoutes(medplum);
        await openDialog(user);
        await user.click(screen.getByTestId("family-care-relationship-child"));
        await fillRequest(user, {
          firstName: "Theo",
          lastName: "Synthetic",
          birthDate: today,
        });

        await user.click(screen.getByTestId("family-care-send"));

        await waitFor(() =>
          expect(
            screen.queryByTestId("family-care-dialog"),
          ).not.toBeInTheDocument(),
        );
        const [request] = await listConsents(medplum);
        expect(request.contained).toEqual([
          expect.objectContaining({ birthDate: today }),
        ]);
      },
    );

    it("refuses a date of birth in the future, and names that are only spaces, moving focus to the first of them", async () => {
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
      expect(screen.getByTestId("family-care-first-name")).toHaveFocus();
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
          patient: requestedPersonReference,
          contained: [
            {
              resourceType: RESOURCE_TYPE.PATIENT,
              id: REQUESTED_PERSON,
              name: [{ given: ["Robert"], family: "Synthetic" }],
              birthDate: "1950-03-02",
            },
          ],
          provision: {
            actor: [
              {
                role: { coding: [role] },
                reference: { reference: getReferenceString(accountPatient) },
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
          within(waiting).getByTestId("family-care-request-title"),
        ).toHaveTextContent(`Robert Synthetic · ${relationshipWords}`);
        expect(
          within(waiting).getByTestId("family-care-request-status"),
        ).toHaveTextContent("Waiting for review");
        expect(
          within(waiting).getByTestId("family-care-request-sent"),
        ).toHaveTextContent(/^Sent /);
        expect(screen.queryByTestId("family-member")).not.toBeInTheDocument();
      },
    );

    it("sends a request for another adult with that relationship in words, and opens no record in the switcher", async () => {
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
          "family-care-request-title",
        ),
      ).toHaveTextContent("Ada Synthetic · Another adult");
      const [request] = await listConsents(medplum);
      expect(request.provision?.actor?.[0].role).toEqual(ANOTHER_ADULT_ROLE);
      expect(await getSwitcherOptionNames(user)).toEqual([
        "Homer Simpson · My record",
      ]);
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

    it.each([
      [
        "Cancel",
        (user: User) => user.click(screen.getByTestId("family-care-cancel")),
      ],
      ["Escape", (user: User) => user.keyboard("{Escape}")],
    ])(
      "closes without sending on %s, and opens empty again",
      async (_closeAction, close) => {
        const user = userEvent.setup();
        const medplum = new MockClient({ profile: HomerSimpson });
        answerSearches(medplum, { openPatients: [accountPatient] });
        const createResource = vi.spyOn(medplum, "createResource");
        renderRoutes(medplum);

        await openDialog(user);
        await user.click(screen.getByTestId("family-care-first-name"));
        await user.paste("Milo");
        await close(user);
        await waitFor(() =>
          expect(
            screen.queryByTestId("family-care-dialog"),
          ).not.toBeInTheDocument(),
        );

        await openDialog(user);
        expect(screen.getByTestId("family-care-first-name")).toHaveValue("");
        expect(createResource).not.toHaveBeenCalled();
      },
    );

    it("stays busy until the list of requests comes back, so pressing Send request again sends nothing more", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const answers: SearchAnswers = { openPatients: [accountPatient] };
      answerSearches(medplum, answers);
      const createResource = vi.spyOn(medplum, "createResource");
      renderRoutes(medplum);
      await screen.findByTestId("family-members-empty");

      await openDialog(user);
      await user.click(screen.getByTestId("family-care-relationship-child"));
      await fillRequest(user, {
        firstName: "Milo",
        lastName: "Synthetic",
        birthDate: "2018-05-01",
      });
      const heldConsentSearch = createHeldAnswer();
      answers.heldConsentSearch = heldConsentSearch.promise;
      await user.click(screen.getByTestId("family-care-send"));
      await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1));

      expect(screen.getByTestId("family-care-send")).toHaveAttribute(
        "aria-busy",
        "true",
      );
      expect(screen.getByTestId("family-care-cancel")).toBeDisabled();
      await user.click(screen.getByTestId("family-care-send"));

      answers.heldConsentSearch = undefined;
      act(() => heldConsentSearch.release());
      expect(
        await screen.findByTestId("family-care-request-sent-message"),
      ).toBeInTheDocument();
      expect(createResource).toHaveBeenCalledTimes(1);
      expect(await screen.findAllByTestId("family-care-request")).toHaveLength(
        1,
      );
    });

    it("cannot be closed while the request is being sent, and opens again with no error after that request failed", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient] });
      const heldCreate = createHeldAnswer();
      vi.spyOn(medplum, "createResource").mockImplementationOnce(async () => {
        await heldCreate.promise;
        throw networkFailure();
      });
      renderRoutes(medplum);

      await openDialog(user);
      await user.click(screen.getByTestId("family-care-relationship-child"));
      await fillRequest(user, {
        firstName: "Milo",
        lastName: "Synthetic",
        birthDate: "2018-05-01",
      });
      await user.click(screen.getByTestId("family-care-send"));

      expect(screen.getByTestId("family-care-cancel")).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(screen.getByTestId("family-care-dialog")).toBeInTheDocument();

      act(() => heldCreate.release());
      expect(await screen.findByTestId("family-care-error")).toHaveTextContent(
        "Something went wrong. Please try again.",
      );
      await user.click(screen.getByTestId("family-care-cancel"));
      await waitFor(() =>
        expect(
          screen.queryByTestId("family-care-dialog"),
        ).not.toBeInTheDocument(),
      );

      await openDialog(user);
      expect(screen.queryByTestId("family-care-error")).not.toBeInTheDocument();
      expect(screen.getByTestId("family-care-first-name")).toHaveValue("");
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
      await user.keyboard("Mo");
      await user.tab();
      await user.keyboard("Li");
      await user.tab();
      await user.keyboard("2018-05-01");
      await user.keyboard("{Enter}");

      expect(
        within(await screen.findByTestId("family-care-request")).getByTestId(
          "family-care-request-title",
        ),
      ).toHaveTextContent("Mo Li · Your child");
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

    const approval = await createApproval(medplum, theo);
    answers.openPatients = [accountPatient, theo];
    await act(() => router.navigate(routes.HOME));
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    expect(await findFamilyMember("Theo Synthetic")).toBeInTheDocument();
    expect(await getSwitcherOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Theo Synthetic · Record you manage",
    ]);

    answers.openPatients = [accountPatient];
    await medplum.updateResource({
      ...approval,
      status: CONSENT_STATUS.INACTIVE,
    });
    await act(() => router.navigate(routes.HOME));
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    expect(
      await screen.findByTestId("family-members-empty"),
    ).toBeInTheDocument();
    expect(await getSwitcherOptionNames(user)).toEqual([
      "Homer Simpson · My record",
    ]);
  });

  it("reads only privacy consents, so a newer consent of another kind about a family member changes nothing on the page", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    await createApproval(medplum, theo, {
      scope: {
        coding: [{ system: CODE_SYSTEM.CONSENT_SCOPE, code: "treatment" }],
      },
      policy: undefined,
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      sourceAttachment: { title: "Consent to treatment" },
    });
    await createApproval(medplum, robert, {
      scope: { coding: [{ system: CODE_SYSTEM.CONSENT_SCOPE, code: "adr" }] },
      sourceAttachment: { title: "Advance directive" },
    });
    answerSearches(medplum, { openPatients: [accountPatient, theo] });
    renderRoutes(medplum);

    const theoCard = await findFamilyMember("Theo Synthetic");
    expect(
      within(theoCard).getByTestId("family-member-status"),
    ).toHaveTextContent(/^Full access$/);
    expect(
      within(theoCard).getByTestId("family-member-basis"),
    ).toHaveTextContent(/^Basis: Parent of a minor$/);
    expect(screen.queryByTestId("family-care-request")).not.toBeInTheDocument();
  });

  it("keeps an approval on the page as a request waiting for review until the person's record opens", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    answerSearches(medplum, { openPatients: [accountPatient] });
    renderRoutes(medplum);

    expect(
      within(await screen.findByTestId("family-care-request")).getByTestId(
        "family-care-request-title",
      ),
    ).toHaveTextContent("Theo Synthetic");
    expect(
      screen.queryByTestId("family-members-empty"),
    ).not.toBeInTheDocument();
  });

  it("opens the account's own record again when the clinic ends access while a family member's record is open", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const approval = await createApproval(medplum, theo);
    const answers: SearchAnswers = { openPatients: [accountPatient, theo] };
    answerSearches(medplum, answers);
    const router = renderRoutes(medplum);
    await openFamilyMemberRecord(user, "Theo Synthetic");

    answers.openPatients = [accountPatient];
    await medplum.updateResource({
      ...approval,
      status: CONSENT_STATUS.INACTIVE,
    });
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    expect(
      await screen.findByTestId("family-members-empty"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    await act(() => router.navigate(routes.HOME));
    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );
  });

  it("asks for the records once when Try again is pressed twice while it asks", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const answers: SearchAnswers = {
      openPatients: [accountPatient, theo],
      failingConsentSearchCount: 1,
    };
    const search = answerSearches(medplum, answers);
    renderRoutes(medplum);
    const error = await screen.findByTestId("family-members-error");
    const countConsentSearches = () =>
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONSENT,
      ).length;
    const consentSearchCount = countConsentSearches();
    let release = () => {};
    answers.heldConsentSearch = new Promise<void>((resolve) => {
      release = resolve;
    });

    const retry = within(error).getByRole("button", { name: "Try again" });
    await user.click(retry);
    await user.click(retry);
    await act(async () => {
      release();
    });

    await findFamilyMember("Theo Synthetic");
    expect(countConsentSearches()).toBe(consentSearchCount + 1);
  });

  it("keeps the open record and the switcher with its last list when the records cannot be listed on a later visit, with the error and Try again beside it", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    const answers: SearchAnswers = { openPatients: [accountPatient, theo] };
    answerSearches(medplum, answers);
    const router = renderRoutes(medplum);
    await openFamilyMemberRecord(user, "Theo Synthetic");

    answers.isPatientSearchFailing = true;
    await act(() => router.navigate(routes.PEOPLE_AND_ACCESS));

    const switcherError = await screen.findByTestId("patient-switcher-error");
    expect(switcherError).toHaveAttribute("role", "alert");
    expect(switcherError).toHaveTextContent(
      "Could not load the records you can open.",
    );
    expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Theo Synthetic · Record you manage. Patient record",
    );
    await act(() => router.navigate(routes.HOME));
    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );
    expect(await getSwitcherOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Theo Synthetic · Record you manage",
    ]);

    answers.isPatientSearchFailing = false;
    await user.click(
      within(screen.getByTestId("patient-switcher-error")).getByTestId(
        "patient-switcher-retry",
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId("patient-switcher-error"),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Theo Synthetic · Record you manage. Patient record",
    );
  });

  it.each([
    ["the records it can open", { failingPatientSearchCount: 1 }],
    ["what the clinic approved", { failingConsentSearchCount: 1 }],
  ])(
    "says when %s cannot be loaded, loads them when the patient tries again, and moves focus to the Family members heading",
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
      expect(
        screen.getByRole("heading", { level: 2, name: "Family members" }),
      ).toHaveFocus();
    },
  );

  it("keeps the message and focus on Try again while it asks again, and after it fails again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    const answers: SearchAnswers = {
      openPatients: [accountPatient, theo],
      failingConsentSearchCount: 2,
    };
    answerSearches(medplum, answers);
    renderRoutes(medplum);
    const error = await screen.findByTestId("family-members-error");
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    answers.heldConsentSearch = held;

    const retry = within(error).getByRole("button", { name: "Try again" });
    await user.click(retry);

    expect(screen.getByTestId("family-members-error")).toBe(error);
    expect(retry).toHaveFocus();
    await act(async () => {
      release();
      await held;
    });
    await act(async () => {});
    expect(screen.getByTestId("family-members-error")).toBe(error);
    expect(retry).toBeInTheDocument();
    expect(retry).toHaveFocus();
  });

  it("leaves focus where the account moved it while Try again asked again, once the records arrive", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createApproval(medplum, theo);
    const answers: SearchAnswers = {
      openPatients: [accountPatient, theo],
      failingConsentSearchCount: 1,
    };
    answerSearches(medplum, answers);
    renderRoutes(medplum);
    const error = await screen.findByTestId("family-members-error");
    let release = () => {};
    answers.heldConsentSearch = new Promise<void>((resolve) => {
      release = resolve;
    });

    await user.click(within(error).getByRole("button", { name: "Try again" }));
    await user.tab();
    await user.tab();
    const movedTo = document.activeElement;
    expect(movedTo).not.toBe(document.body);
    act(() => release());

    expect(await findFamilyMember("Theo Synthetic")).toBeInTheDocument();
    expect(movedTo).toHaveFocus();
  });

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
        "Helping with booking is separate from access to the record",
        "Helping with their appointments is a separate matter for the clinic, and one does not bring the other.",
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

    it("says on every page what the access covers, and that pages for anything else show nothing from the record", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        ...limitedApproval("2030-01-01"),
      });
      await createAppointment(
        medplum,
        APPOINTMENT_STATUS.BOOKED,
        new Date(Date.now() + DAY_IN_MILLISECONDS),
        {
          participant: [
            {
              actor: createReference(robert),
              status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
            },
          ],
        },
      );
      answerSearches(medplum, { openPatients: [accountPatient, robert] });
      const router = renderRoutes(medplum);

      await openRecordFromPage(user, "Robert Synthetic");

      for (const path of [
        routes.HOME,
        routes.APPOINTMENTS,
        routes.CARE_PLANS,
        routes.HEALTH_PROFILE,
        routes.HEALTH_RECORDS,
        routes.MEDICATIONS,
        routes.TEST_RESULTS,
        routes.PEOPLE_AND_ACCESS,
      ]) {
        await act(() => router.navigate(path));
        expect(router.state.location.pathname).toBe(path);
        expect(
          await screen.findByTestId("limited-access-notice"),
        ).toHaveTextContent(
          "Your access to Robert Synthetic's record covers appointments and where the records come from, apart from appointments the clinic marks restricted or very restricted. Pages for anything else show nothing from this record.",
        );
      }
    });

    it("shows no notice on a record opened with full access, or on the account's own record, even when a limited approval names the account owner's own record", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, theo);
      await createApproval(medplum, accountPatient, {
        ...limitedApproval("2030-01-01", theo),
      });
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

    it("warns that the clinic has not recorded what the access covers when the record opens with no approval", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerSearches(medplum, { openPatients: [accountPatient, robert] });
      renderRoutes(medplum);

      await openRecordFromPage(user, "Robert Synthetic");

      expect(
        await screen.findByTestId("limited-access-notice"),
      ).toHaveTextContent(
        "The clinic has not recorded what your access to Robert Synthetic's record covers. A page that shows nothing may be one your access leaves out, not an empty record.",
      );
    });

    it("keeps what the access covers on screen when a later request for it fails", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        ...limitedApproval("2030-01-01"),
      });
      const answers: SearchAnswers = { openPatients: [accountPatient, robert] };
      answerSearches(medplum, answers);
      const router = renderRoutes(medplum);
      await findFamilyMember("Robert Synthetic");
      answers.failingConsentSearchCount = Number.POSITIVE_INFINITY;

      await openRecordFromPage(user, "Robert Synthetic");
      await act(() => router.navigate(routes.APPOINTMENTS));

      expect(
        await screen.findByTestId("limited-access-notice"),
      ).toHaveTextContent(
        "Your access to Robert Synthetic's record covers appointments",
      );
    });

    it("says when what the access covers cannot be loaded before any answer, and loads it again on Try again", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        ...limitedApproval("2030-01-01"),
      });
      const answers: SearchAnswers = {
        openPatients: [accountPatient, robert],
        failingConsentSearchCount: Number.POSITIVE_INFINITY,
      };
      answerSearches(medplum, answers);
      renderRoutes(medplum);
      await user.click(await screen.findByTestId("patient-switcher"));
      await user.click(
        await screen.findByTestId(`patient-option-${robert.id}`),
      );

      const notice = await screen.findByTestId("limited-access-notice");
      expect(notice).toHaveTextContent(
        "Could not load what your access to Robert Synthetic's record covers.",
      );
      expect(notice).toHaveAttribute("role", "alert");
      answers.failingConsentSearchCount = 0;
      await user.click(
        within(notice).getByRole("button", { name: "Try again" }),
      );

      await waitFor(() =>
        expect(screen.getByTestId("limited-access-notice")).toHaveTextContent(
          "Your access to Robert Synthetic's record covers appointments",
        ),
      );
      expect(screen.getByTestId("limited-access-notice-region")).toHaveFocus();
    });

    it("keeps the notice and focus on its Try again while it asks again, and after it fails again", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        ...limitedApproval("2030-01-01"),
      });
      const answers: SearchAnswers = {
        openPatients: [accountPatient, robert],
        failingConsentSearchCount: Number.POSITIVE_INFINITY,
      };
      answerSearches(medplum, answers);
      renderRoutes(medplum);
      await user.click(await screen.findByTestId("patient-switcher"));
      await user.click(
        await screen.findByTestId(`patient-option-${robert.id}`),
      );
      const notice = await screen.findByTestId("limited-access-notice");
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      answers.heldConsentSearch = held;

      const retry = within(notice).getByRole("button", { name: "Try again" });
      await user.click(retry);

      expect(screen.getByTestId("limited-access-notice")).toBe(notice);
      expect(retry).toHaveFocus();
      expect(retry).toHaveAttribute("aria-busy", "true");
      await act(async () => {
        release();
        await held;
      });
      await act(async () => {});
      expect(screen.getByTestId("limited-access-notice")).toHaveTextContent(
        "Could not load what your access to Robert Synthetic's record covers.",
      );
      expect(retry).toBeInTheDocument();
      expect(retry).toHaveFocus();
      expect(retry).not.toHaveAttribute("aria-busy");
    });

    it("moves focus to where the notice was and says the access loaded when Try again finds full access, so the notice leaves the page", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert);
      const answers: SearchAnswers = {
        openPatients: [accountPatient, robert],
        failingConsentSearchCount: Number.POSITIVE_INFINITY,
      };
      answerSearches(medplum, answers);
      renderRoutes(medplum);
      await user.click(await screen.findByTestId("patient-switcher"));
      await user.click(
        await screen.findByTestId(`patient-option-${robert.id}`),
      );
      const notice = await screen.findByTestId("limited-access-notice");
      answers.failingConsentSearchCount = 0;

      await user.click(
        within(notice).getByRole("button", { name: "Try again" }),
      );

      await waitFor(() =>
        expect(
          screen.queryByTestId("limited-access-notice"),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByTestId("limited-access-notice-region")).toHaveFocus();
      const status = screen.getByTestId("limited-access-notice-status");
      expect(status).toHaveAttribute("role", "status");
      expect(status).toHaveTextContent(
        /^Loaded your access to Robert Synthetic's record: full access.$/,
      );
    });

    it("loads the notice when the record is opened from the switcher on another page, before People & access has asked for anything", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createApproval(medplum, robert, {
        ...limitedApproval("2030-01-01"),
      });
      answerSearches(medplum, { openPatients: [accountPatient, robert] });
      renderRoutes(medplum, routes.HOME);

      await user.click(await screen.findByTestId("patient-switcher"));
      await user.click(
        await screen.findByTestId(`patient-option-${robert.id}`),
      );

      expect(
        await screen.findByTestId("limited-access-notice"),
      ).toHaveTextContent(
        "Your access to Robert Synthetic's record covers appointments",
      );
    });
  });
});
