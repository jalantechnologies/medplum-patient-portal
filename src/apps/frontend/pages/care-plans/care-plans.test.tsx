import { createReference, type WithId } from "@medplum/core";
import type {
  CareTeam,
  Goal,
  Patient,
  ServiceRequest,
} from "@medplum/fhirtypes";
import { MockClient, HomerSimpson } from "@medplum/mock";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
} from "react-router";
import {
  Fragment,
  StrictMode,
  type ComponentType,
  type PropsWithChildren,
} from "react";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import {
  CARE_PLAN_ACTIVITY_STATUS,
  CARE_PLAN_STATUS,
  CARE_TEAM_STATUS,
  GOAL_LIFECYCLE_STATUS,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
  SERVICE_REQUEST_INTENT,
  SERVICE_REQUEST_STATUS,
} from "../../constants/fhir";
import routes, {
  CARE_PLANS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import {
  CarePlanListProvider,
  CareTeamProvider,
  GoalProvider,
  PatientProvider,
  RecordSourceProvider,
  ServiceRequestProvider,
} from "../../providers";
import {
  assertValidResource,
  createCarePlan,
  createRecordSources,
  doctor,
  mapleDental,
  networkFailure,
  oakDermatology,
  readSearchRequest,
  RECEIVED_AT,
  receiveRecordsAt,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  ALL_SOURCES,
  answerAsServer,
  chooseRecordSource,
} from "../../test-record-filter";
import { showDatesInChicago } from "../../test-time-zone";
import CarePlans from "./care-plans.page";

const CURRENT_PLANS = CARE_PLANS_TAB.CURRENT.key;
const PAST_PLANS = CARE_PLANS_TAB.PAST.key;
const GOALS = CARE_PLANS_TAB.GOALS.key;
const REFERRALS_AND_ORDERS = CARE_PLANS_TAB.REFERRALS_AND_ORDERS.key;
const CARE_TEAM = CARE_PLANS_TAB.CARE_TEAM.key;
const dentist = { display: "Dr. Lena Synthetic" };
const ENTER_KEY_CODE = 13;
const ARROW_RIGHT_KEY_CODE = 39;

const renderCarePlans = (
  medplum: MockClient,
  path: InitialEntry = routes.CARE_PLANS,
  Mode: ComponentType<PropsWithChildren> = Fragment,
) => {
  const router = createMemoryRouter(
    [
      {
        path: routes.CARE_PLANS,
        element: (
          <CarePlanListProvider>
            <GoalProvider>
              <ServiceRequestProvider>
                <CareTeamProvider>
                  <CarePlans />
                </CareTeamProvider>
              </ServiceRequestProvider>
            </GoalProvider>
          </CarePlanListProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <Mode>
      <TestProviders medplum={medplum}>
        <PatientProvider>
          <RecordSourceProvider>
            <RouterProvider router={router} />
          </RecordSourceProvider>
        </PatientProvider>
      </TestProviders>
    </Mode>,
  );
  return router;
};

const createEleanorsPlans = async (medplum: MockClient) => {
  await createRecordSources(medplum, [oakDermatology, mapleDental]);
  const eczemaCare = await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
    title: "Eczema care",
    description: "Moisturize twice a day and avoid hot showers.",
    period: { start: "2026-10-20" },
    created: "2026-10-18",
    author: doctor,
    activity: [
      {
        detail: {
          status: CARE_PLAN_ACTIVITY_STATUS.SCHEDULED,
          description: "Follow-up review",
          scheduledPeriod: { start: "2026-11-03" },
        },
      },
    ],
    meta: { source: oakDermatology.address },
  });
  const dentalCheckup = await createCarePlan(
    medplum,
    CARE_PLAN_STATUS.COMPLETED,
    {
      title: "Dental checkup",
      description: "Completed dental checkup.",
      period: { start: "2025-04-08", end: "2025-04-08" },
      author: dentist,
      meta: { source: mapleDental.address },
    },
  );
  return { dentalCheckup, eczemaCare };
};

const openTab = async (
  user: ReturnType<typeof userEvent.setup>,
  tabKey: string,
) => {
  await user.click(screen.getByTestId(`${tabKey}-tab`));
  return screen.getByTestId(`${tabKey}-panel`);
};

const listPlanCards = async (panel: HTMLElement, tabKey: string) =>
  within(panel).findAllByTestId(`${tabKey}-record`);

const getPlanToggle = (card: HTMLElement, tabKey: string) =>
  within(card).getByTestId(`${tabKey}-record-plan-toggle`);

const getViewButton = (card: HTMLElement, tabKey: string) =>
  within(card).getByTestId(`${tabKey}-record-view`);

const getRetryButton = () =>
  within(screen.getByTestId("care-plans-error-retry")).getByRole("button");

const readCard = (card: HTMLElement, tabKey: string) => ({
  byline: within(card).queryByTestId(`${tabKey}-record-byline`)?.textContent,
  status: within(card).getByTestId(`${tabKey}-record-status`).textContent,
  title: within(card).getByTestId(`${tabKey}-record-title`).textContent,
});

describe("Care plans", () => {
  it("shows whose record it is, the title, and a tab for current plans, past plans, goals, referrals and orders, and the care team, with current plans open", async () => {
    renderCarePlans(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("care-plans-record-owner")).toHaveTextContent(
      "Your record · Homer Simpson",
    );
    const title = screen.getByTestId("care-plans-title");
    expect(title.tagName).toBe("H1");
    expect(title).toHaveTextContent(/^Care plans & referrals$/);
    expect(screen.getByTestId("care-plans")).toHaveTextContent(
      "Care plans & referralsWhat your care teams recorded, the next steps, and the status of earlier care.",
    );
    expect(
      [CURRENT_PLANS, PAST_PLANS, GOALS, REFERRALS_AND_ORDERS, CARE_TEAM].map(
        (tabKey) => screen.getByTestId(`${tabKey}-tab`).textContent,
      ),
    ).toEqual([
      "Current plans",
      "Past plans",
      "Goals",
      "Referrals & orders",
      "Care team",
    ]);
    expect(screen.getByTestId(`${CURRENT_PLANS}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId(`${CURRENT_PLANS}-empty`),
    ).toBeInTheDocument();
  });

  it("lists the patient's current plans with their clinic, clinician and status, and their plan and next steps as the clinic wrote them", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    answerAsServer(medplum);

    renderCarePlans(medplum);

    const panel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    const [card] = await listPlanCards(panel, CURRENT_PLANS);
    expect(readCard(card, CURRENT_PLANS)).toEqual({
      byline: `${oakDermatology.name} · Dr. Mira Synthetic`,
      status: "Ongoing in source",
      title: "Eczema care",
    });
    expect(
      within(card).getByTestId(`${CURRENT_PLANS}-record-title`).tagName,
    ).toBe("H2");
    const planToggle = getPlanToggle(card, CURRENT_PLANS);
    expect(planToggle).toHaveRole("button");
    expect(planToggle).toHaveTextContent("Plan and next steps");

    await user.click(planToggle);

    expect(
      within(card).getByTestId(`${CURRENT_PLANS}-record-plan`),
    ).toHaveTextContent(
      "Moisturize twice a day and avoid hot showers.Follow-up review · November 3, 2026",
    );
  });

  it("lists the patient's past plans under Past plans, and none of them under Current plans", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    renderCarePlans(medplum);
    await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    const panel = await openTab(user, PAST_PLANS);

    const cards = await listPlanCards(panel, PAST_PLANS);
    expect(cards.map((card) => readCard(card, PAST_PLANS))).toEqual([
      {
        byline: `${mapleDental.name} · Dr. Lena Synthetic`,
        status: "Completed",
        title: "Dental checkup",
      },
    ]);
  });

  it("lists a plan on hold as current, a plan stopped early, completed or of unknown status as past, and a draft or a plan entered in error on neither", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    for (const [title, status, start] of [
      ["Physiotherapy", CARE_PLAN_STATUS.ON_HOLD, "2026-09-01"],
      ["Diet", CARE_PLAN_STATUS.REVOKED, "2026-08-15"],
      ["Flu season care", CARE_PLAN_STATUS.COMPLETED, "2026-07-01"],
      ["Weight management", CARE_PLAN_STATUS.UNKNOWN, "2026-06-01"],
      ["Sleep care", CARE_PLAN_STATUS.DRAFT, "2026-05-01"],
      ["Mistaken plan", CARE_PLAN_STATUS.ENTERED_IN_ERROR, "2026-04-01"],
    ] as const) {
      await createCarePlan(medplum, status, {
        title,
        period: { start },
      });
    }
    renderCarePlans(medplum);

    const currentCards = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );
    expect(
      currentCards.map((card) => readCard(card, CURRENT_PLANS).title),
    ).toEqual(["Physiotherapy"]);
    expect(readCard(currentCards[0], CURRENT_PLANS).status).toBe("On hold");

    const pastCards = await listPlanCards(
      await openTab(user, PAST_PLANS),
      PAST_PLANS,
    );
    expect(
      pastCards.map((card) => {
        const { status, title } = readCard(card, PAST_PLANS);
        return [title, status];
      }),
    ).toEqual([
      ["Diet", "Stopped early"],
      ["Flu season care", "Completed"],
      ["Weight management", "Status unknown"],
    ]);
  });

  it("lists a plan with no dates on its tab, after the dated ones", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Physiotherapy",
    });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });
    renderCarePlans(medplum);

    const cards = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );
    expect(cards.map((card) => readCard(card, CURRENT_PLANS).title)).toEqual([
      "Eczema care",
      "Physiotherapy",
    ]);
  });

  it("never shows a plan stopped early as completed, in its card or in its record", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.REVOKED, {
      title: "Diet",
      period: { start: "2026-08-15" },
    });
    renderCarePlans(medplum, `${routes.CARE_PLANS}?tab=${PAST_PLANS}`);

    const [card] = await listPlanCards(
      screen.getByTestId(`${PAST_PLANS}-panel`),
      PAST_PLANS,
    );
    expect(
      within(card).getByTestId(`${PAST_PLANS}-record-status`).textContent,
    ).toBe("Stopped early");
    expect(card).not.toHaveTextContent(/complete/i);
    await user.click(within(card).getByTestId(`${PAST_PLANS}-record-view`));
    const dialog = await screen.findByTestId("care-plan-dialog");
    expect(within(dialog).getByTestId("care-plan-status").textContent).toBe(
      "Stopped early",
    );
    expect(dialog).not.toHaveTextContent(/complete/i);
  });

  it("shows the dates a plan applies, when it was recorded, its source and when the portal received it under Dates and source", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    const datesToggle = within(card).getByTestId(
      `${CURRENT_PLANS}-record-dates-toggle`,
    );
    expect(datesToggle).toHaveRole("button");
    expect(datesToggle).toHaveTextContent("Dates and source");
    await user.click(datesToggle);

    const dates = within(card).getByTestId(`${CURRENT_PLANS}-record-dates`);
    expect(dates.tagName).toBe("DL");
    expect(
      Array.from(dates.children, ({ tagName, textContent }) => [
        tagName,
        textContent,
      ]),
    ).toEqual([
      ["DT", "Plan dates"],
      ["DD", "From October 20, 2026"],
      ["DT", "Recorded"],
      ["DD", "October 18, 2026"],
      ["DT", "Source"],
      ["DD", oakDermatology.name],
      ["DT", "Received"],
      ["DD", "October 28, 2026"],
    ]);
  });

  it.each([
    ["nothing at all", {}],
    [
      "only steps already finished",
      {
        activity: [
          {
            detail: {
              status: CARE_PLAN_ACTIVITY_STATUS.COMPLETED,
              description: "Patch test",
            },
          },
        ],
      },
    ],
  ])(
    "says the clinic recorded no plan or open next steps for a plan that records %s",
    async (_, recorded) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
        title: "Weight management",
        ...recorded,
      });
      renderCarePlans(medplum);
      const [card] = await listPlanCards(
        screen.getByTestId(`${CURRENT_PLANS}-panel`),
        CURRENT_PLANS,
      );

      await user.click(getPlanToggle(card, CURRENT_PLANS));

      expect(
        within(card).getByTestId(`${CURRENT_PLANS}-record-plan`).textContent,
      ).toBe("The clinic recorded no plan or open next steps.");
    },
  );

  it.each([
    ["only that step", []],
    [
      "that step and one already finished",
      [
        {
          detail: {
            status: CARE_PLAN_ACTIVITY_STATUS.COMPLETED,
            description: "Patch test",
          },
        },
      ],
    ],
  ])(
    "says a plan has steps linked to other records, and never that it has no open next steps, for a plan that records %s",
    async (_, otherActivity) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
        title: "Weight management",
        activity: [
          {
            reference: {
              reference: `${RESOURCE_TYPE.APPOINTMENT}/synthetic`,
              display: "Patch test appointment",
            },
          },
          ...otherActivity,
        ],
      });
      renderCarePlans(medplum);
      const [card] = await listPlanCards(
        screen.getByTestId(`${CURRENT_PLANS}-panel`),
        CURRENT_PLANS,
      );

      await user.click(getPlanToggle(card, CURRENT_PLANS));

      expect(
        within(card).getByTestId(`${CURRENT_PLANS}-record-plan`).textContent,
      ).toBe(
        "This plan has steps linked to other records, such as an appointment.",
      );
    },
  );

  it("shows the notes a clinic wrote on a plan with no description, in its card and in its record, and never says it recorded no plan", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Weight management",
      note: [
        {
          text: "Eat less salt.",
          authorString: "Dr. Mira Synthetic",
          time: "2026-10-20",
        },
      ],
    });
    renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    await user.click(getPlanToggle(card, CURRENT_PLANS));

    const plan = within(card).getByTestId(`${CURRENT_PLANS}-record-plan`);
    expect(within(plan).getByTestId("health-record-note").textContent).toBe(
      "Eat less salt.",
    );
    expect(
      within(plan).getByTestId("health-record-note-writer").textContent,
    ).toBe("By Dr. Mira Synthetic, October 20, 2026");
    expect(plan.textContent).toBe(
      "Eat less salt.By Dr. Mira Synthetic, October 20, 2026",
    );

    await user.click(getViewButton(card, CURRENT_PLANS));

    const dialog = await screen.findByTestId("care-plan-dialog");
    expect(within(dialog).getByTestId("health-record-note").textContent).toBe(
      "Eat less salt.",
    );
  });

  it("names the clinic once when the plan's author is the clinic itself, in its card and in its record", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Eczema care",
      author: {
        reference: `${RESOURCE_TYPE.ORGANIZATION}/oak`,
        display: oakDermatology.name,
      },
      meta: { source: oakDermatology.address },
    });
    answerAsServer(medplum);
    renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    expect(readCard(card, CURRENT_PLANS).byline).toBe(oakDermatology.name);

    await user.click(getViewButton(card, CURRENT_PLANS));

    const dialog = await screen.findByTestId("care-plan-dialog");
    expect(within(dialog).getByTestId("care-plan-details").textContent).toBe(
      `PatientHomer SimpsonSource${oakDermatology.name}ReceivedOctober 28, 2026`,
    );
  });

  it("keeps the line breaks in a plan the clinic wrote over several lines", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const description = "Moisturize twice a day.\nAvoid hot showers.";
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Eczema care",
      description,
    });
    renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    await user.click(getPlanToggle(card, CURRENT_PLANS));

    const paragraph = within(card).getByTestId(
      `${CURRENT_PLANS}-record-description`,
    );
    expect(paragraph.textContent).toBe(description);
    expect(paragraph).toHaveStyle({ whiteSpace: "pre-line" });
  });

  it("opens a plan's record, with the patient, source, dates and author, and closes it, keeping the address in step", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { eczemaCare } = await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    const router = renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );

    const viewButton = getViewButton(card, CURRENT_PLANS);
    expect(viewButton).toHaveAccessibleName("View record: Eczema care");
    await user.click(viewButton);

    const dialog = await screen.findByTestId("care-plan-dialog");
    expect(dialog).toHaveAccessibleName("Eczema care");
    expect(dialog).toHaveTextContent("Ongoing in source");
    expect(dialog).toHaveTextContent(
      "Moisturize twice a day and avoid hot showers.",
    );
    expect(within(dialog).getByTestId("care-plan-details")).toHaveTextContent(
      `PatientHomer SimpsonSource${oakDermatology.name}Plan datesFrom October 20, 2026RecordedOctober 18, 2026ReceivedOctober 28, 2026AuthorDr. Mira Synthetic`,
    );
    expect(router.state.location.search).toBe(`?plan=${eczemaCare.id}`);

    await user.click(within(dialog).getByTestId("care-plan-close"));

    await waitFor(() =>
      expect(screen.queryByTestId("care-plan-dialog")).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe("");
  });

  it("opens on the tab and with the record the address names, as Home's links do", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsPlans(medplum);
    answerAsServer(medplum);

    renderCarePlans(
      medplum,
      `${routes.CARE_PLANS}?tab=${PAST_PLANS}&plan=${dentalCheckup.id}`,
    );

    expect(screen.getByTestId(`${PAST_PLANS}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByTestId("care-plan-dialog")).toHaveAccessibleName(
      "Dental checkup",
    );
  });

  it("opens nothing for a plan the address names that is not on the open tab, and drops it from the address when the patient changes tab", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    const router = renderCarePlans(
      medplum,
      `${routes.CARE_PLANS}?tab=${CURRENT_PLANS}&plan=${dentalCheckup.id}`,
    );
    await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );
    expect(screen.queryByTestId("care-plan-dialog")).not.toBeInTheDocument();

    const pastPanel = await openTab(user, PAST_PLANS);

    expect(
      (await listPlanCards(pastPanel, PAST_PLANS)).map(
        (card) => readCard(card, PAST_PLANS).title,
      ),
    ).toEqual(["Dental checkup"]);
    expect(router.state.location.search).toBe(`?tab=${PAST_PLANS}`);
    expect(screen.queryByTestId("care-plan-dialog")).not.toBeInTheDocument();
  });

  it("narrows both tabs to the chosen source, keeps it in the address, and lists every plan again for All sources", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Cleaning schedule",
      period: { start: "2026-09-01" },
      meta: { source: mapleDental.address },
    });
    const router = renderCarePlans(medplum);
    const currentPanel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    await waitFor(async () =>
      expect(await listPlanCards(currentPanel, CURRENT_PLANS)).toHaveLength(2),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(async () =>
      expect(
        (await listPlanCards(currentPanel, CURRENT_PLANS)).map(
          (card) => readCard(card, CURRENT_PLANS).title,
        ),
      ).toEqual(["Eczema care"]),
    );
    expect(router.state.location.search).toMatch(/source=/);
    const pastPanel = await openTab(user, PAST_PLANS);
    expect(
      await within(pastPanel).findByTestId(`${PAST_PLANS}-no-match`),
    ).toBeInTheDocument();

    await chooseRecordSource(user, ALL_SOURCES);

    expect(
      (await listPlanCards(pastPanel, PAST_PLANS)).map(
        (card) => readCard(card, PAST_PLANS).title,
      ),
    ).toEqual(["Dental checkup"]);
  });

  it("shows only the signed-in patient's plans", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Another patient's plan",
      period: { start: "2026-10-21" },
      subject: createReference(otherPatient),
    });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });

    renderCarePlans(medplum);

    const panel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CURRENT_PLANS)).map(
          (card) => readCard(card, CURRENT_PLANS).title,
        ),
      ).toEqual(["Eczema care"]),
    );
  });

  it("shows the newest page of plans first, and the older ones when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const planCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < planCount; index += 1) {
      await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
        title: `Plan ${index + 1}`,
        period: {
          start: new Date(Date.UTC(2020, 0, 1 + index))
            .toISOString()
            .slice(0, 10),
        },
      });
    }

    renderCarePlans(medplum);

    const panel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    await user.click(within(panel).getByTestId(`${CURRENT_PLANS}-more`));

    await waitFor(async () =>
      expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(planCount),
    );
    const titles = (await listPlanCards(panel, CURRENT_PLANS)).map(
      (card) => readCard(card, CURRENT_PLANS).title,
    );
    expect(titles[0]).toBe(`Plan ${planCount}`);
    expect(titles.at(-1)).toBe("Plan 1");
    expect(
      within(panel).queryByTestId(`${CURRENT_PLANS}-more`),
    ).not.toBeInTheDocument();
  });

  it("keeps the chosen source when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    const planCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < planCount; index += 1) {
      await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
        title: `Skin plan ${index + 1}`,
        period: {
          start: new Date(Date.UTC(2020, 0, 1 + index))
            .toISOString()
            .slice(0, 10),
        },
        meta: { source: oakDermatology.address },
      });
    }
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
      title: "Cleaning schedule",
      period: { start: "2019-06-01" },
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum);
    renderCarePlans(medplum);
    const panel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    await listPlanCards(panel, CURRENT_PLANS);
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(async () =>
      expect(
        readCard((await listPlanCards(panel, CURRENT_PLANS))[0], CURRENT_PLANS)
          .title,
      ).toBe(`Skin plan ${planCount}`),
    );

    await user.click(within(panel).getByTestId(`${CURRENT_PLANS}-more`));

    await waitFor(async () =>
      expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(planCount),
    );
    expect(
      (await listPlanCards(panel, CURRENT_PLANS)).map(
        (card) => readCard(card, CURRENT_PLANS).title,
      ),
    ).not.toContain("Cleaning schedule");
  });

  it("says when the patient has no current plans, and no past plans", async () => {
    const user = userEvent.setup();
    renderCarePlans(new MockClient({ profile: HomerSimpson }));

    expect(
      await screen.findByTestId(`${CURRENT_PLANS}-empty`),
    ).toHaveTextContent("No current plans available");
    await openTab(user, PAST_PLANS);
    expect(await screen.findByTestId(`${PAST_PLANS}-empty`)).toHaveTextContent(
      "No past plans available",
    );
  });

  it.each([
    ["current plans", CURRENT_PLANS, CARE_PLAN_STATUS.ACTIVE, "Eczema care"],
    ["past plans", PAST_PLANS, CARE_PLAN_STATUS.COMPLETED, "Dental checkup"],
  ])(
    "shows an error when the %s cannot be read, and lists them once the patient tries again",
    async (_, tabKey, tabStatus, title) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createEleanorsPlans(medplum);
      let arePlansReachable = false;
      answerAsServer(medplum, async (resourceType, searchRequest) => {
        const isTabSearch = searchRequest.filters?.some(
          ({ code, value }) =>
            code === SEARCH_PARAMETER.STATUS &&
            value.split(SEARCH_VALUE_SEPARATOR).includes(tabStatus),
        );
        if (
          resourceType === RESOURCE_TYPE.CARE_PLAN &&
          isTabSearch &&
          !arePlansReachable
        ) {
          throw networkFailure();
        }
      });
      renderCarePlans(medplum, `${routes.CARE_PLANS}?tab=${tabKey}`);

      const error = await screen.findByTestId("care-plans-error");
      expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      arePlansReachable = true;
      await user.click(getRetryButton());

      const cards = await listPlanCards(
        screen.getByTestId(`${tabKey}-panel`),
        tabKey,
      );
      expect(cards.map((card) => readCard(card, tabKey).title)).toEqual([
        title,
      ]);
      expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
    },
  );

  it("lists the plans without their clinic and shows an error while the clinics cannot be read, and names the clinic once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    let areSourcesReachable = false;
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
        throw networkFailure();
      }
    });
    renderCarePlans(medplum);

    const error = await screen.findByTestId("care-plans-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );
    await waitFor(() =>
      expect(readCard(card, CURRENT_PLANS).byline).toBe("Dr. Mira Synthetic"),
    );
    areSourcesReachable = true;
    await user.click(getRetryButton());

    await waitFor(() =>
      expect(readCard(card, CURRENT_PLANS).byline).toBe(
        `${oakDermatology.name} · Dr. Mira Synthetic`,
      ),
    );
    expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
  });

  it("keeps the plans already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const planCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < planCount; index += 1) {
      await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
        title: `Plan ${index + 1}`,
        period: {
          start: new Date(Date.UTC(2020, 0, 1 + index))
            .toISOString()
            .slice(0, 10),
        },
      });
    }
    let arePlansReachable = true;
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.CARE_PLAN && !arePlansReachable) {
        throw networkFailure();
      }
    });
    renderCarePlans(medplum);
    const panel = screen.getByTestId(`${CURRENT_PLANS}-panel`);
    expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    arePlansReachable = false;

    await user.click(within(panel).getByTestId(`${CURRENT_PLANS}-more`));

    expect(await screen.findByTestId("care-plans-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      within(panel).queryByTestId(`${CURRENT_PLANS}-unavailable`),
    ).not.toBeInTheDocument();
    arePlansReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(await listPlanCards(panel, CURRENT_PLANS)).toHaveLength(planCount),
    );
    expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
  });

  it("opens a plan's next steps and its record with the keyboard", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsPlans(medplum);
    answerAsServer(medplum);
    renderCarePlans(medplum);
    const [card] = await listPlanCards(
      screen.getByTestId(`${CURRENT_PLANS}-panel`),
      CURRENT_PLANS,
    );
    const planButton = getPlanToggle(card, CURRENT_PLANS);

    for (
      let step = 0;
      step < 20 && document.activeElement !== planButton;
      step += 1
    ) {
      await user.tab();
    }
    expect(planButton).toHaveFocus();
    fireEvent.keyDown(planButton, { key: "Enter", keyCode: ENTER_KEY_CODE });
    expect(
      await within(card).findByTestId(`${CURRENT_PLANS}-record-plan`),
    ).toBeVisible();

    const viewButton = getViewButton(card, CURRENT_PLANS);
    for (
      let step = 0;
      step < 20 && document.activeElement !== viewButton;
      step += 1
    ) {
      await user.tab();
    }
    expect(viewButton).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByTestId("care-plan-dialog")).toBeInTheDocument();
  });
});

const referenceTo = (resourceType: string, identifier: string) => ({
  reference: [resourceType, identifier].join(REFERENCE_SEGMENT_SEPARATOR),
});

const createGoal = (
  medplum: MockClient,
  overrides: Partial<Goal> = {},
): Promise<WithId<Goal>> =>
  medplum.createResource<Goal>(
    assertValidResource({
      resourceType: RESOURCE_TYPE.GOAL,
      lifecycleStatus: GOAL_LIFECYCLE_STATUS.ACTIVE,
      description: { text: "Goal" },
      subject: createReference(HomerSimpson),
      ...overrides,
    }),
  );

const createServiceRequest = (
  medplum: MockClient,
  overrides: Partial<ServiceRequest> = {},
): Promise<WithId<ServiceRequest>> =>
  medplum.createResource<ServiceRequest>(
    assertValidResource({
      resourceType: RESOURCE_TYPE.SERVICE_REQUEST,
      status: SERVICE_REQUEST_STATUS.ACTIVE,
      intent: SERVICE_REQUEST_INTENT.ORDER,
      subject: createReference(HomerSimpson),
      ...overrides,
    }),
  );

const createCareTeam = (
  medplum: MockClient,
  overrides: Partial<CareTeam> = {},
): Promise<WithId<CareTeam>> =>
  medplum.createResource<CareTeam>(
    assertValidResource({
      resourceType: RESOURCE_TYPE.CARE_TEAM,
      status: CARE_TEAM_STATUS.ACTIVE,
      subject: createReference(HomerSimpson),
      ...overrides,
    }),
  );

const takePartAsClinician = (
  identifier: string,
  display: string,
  role: string,
) => ({
  member: { ...referenceTo(RESOURCE_TYPE.PRACTITIONER, identifier), display },
  role: [{ text: role }],
});

const createPatientClient = async (): Promise<MockClient> => {
  const medplum = new MockClient({ profile: HomerSimpson });
  for (const serviceRequest of await medplum.searchResources(
    RESOURCE_TYPE.SERVICE_REQUEST,
  )) {
    await medplum.deleteResource(
      RESOURCE_TYPE.SERVICE_REQUEST,
      serviceRequest.id,
    );
  }
  return medplum;
};

const createEleanorsCareRecords = async (medplum: MockClient) => {
  receiveRecordsAt(RECEIVED_AT);
  await createRecordSources(medplum, [oakDermatology, mapleDental]);
  await createGoal(medplum, {
    description: { text: "Fewer eczema flare-ups" },
    achievementStatus: { text: "In progress" },
    startDate: "2026-10-20",
    target: [
      {
        measure: { text: "Eczema flare-ups" },
        detailString: "One flare-up a month",
        dueDate: "2027-01-20",
      },
    ],
    expressedBy: doctor,
    meta: { source: oakDermatology.address },
  });
  await createGoal(medplum, {
    description: { text: "Floss once a day" },
    lifecycleStatus: GOAL_LIFECYCLE_STATUS.COMPLETED,
    achievementStatus: { text: "Achieved" },
    startDate: "2025-04-08",
    expressedBy: dentist,
    meta: { source: mapleDental.address },
  });
  await createServiceRequest(medplum, {
    code: { text: "Referral to an allergy clinic for patch testing" },
    authoredOn: "2026-10-20",
    requester: doctor,
    performer: [{ display: "Allergy clinic" }],
    patientInstruction: "The allergy clinic will call you to book a visit.",
    meta: { source: oakDermatology.address },
  });
  await createServiceRequest(medplum, {
    code: { text: "Dental X-rays" },
    status: SERVICE_REQUEST_STATUS.COMPLETED,
    authoredOn: "2025-04-08",
    requester: dentist,
    meta: { source: mapleDental.address },
  });
  await createCareTeam(medplum, {
    period: { start: "2026-10-20" },
    participant: [
      takePartAsClinician("mira", doctor.display, "Dermatologist"),
      { member: createReference(HomerSimpson), role: [{ text: "Patient" }] },
    ],
    meta: { source: oakDermatology.address },
  });
  await createCareTeam(medplum, {
    period: { start: "2025-04-08" },
    participant: [takePartAsClinician("lena", dentist.display, "Dentist")],
    meta: { source: mapleDental.address },
  });
};

const readMemberCard = (card: HTMLElement) => ({
  byline: within(card).queryByTestId(`${CARE_TEAM}-record-byline`)?.textContent,
  name: within(card).getByTestId(`${CARE_TEAM}-record-title`).textContent,
});

const listTitles = async (panel: HTMLElement, tabKey: string) =>
  (await listPlanCards(panel, tabKey)).map(
    (card) => within(card).getByTestId(`${tabKey}-record-title`).textContent,
  );

const isPatientSearch =
  (resourceType: string) =>
  (searchedType: string, { filters = [] }: { filters?: { code: string }[] }) =>
    searchedType === resourceType &&
    filters.some(({ code }) => code === SEARCH_PARAMETER.PATIENT);

const openTabAddress = (tabKey: string) =>
  `${routes.CARE_PLANS}?${new URLSearchParams({ [ROUTE_SEARCH_PARAMETER.TAB]: tabKey })}`;

const dayAfterStart = (index: number) =>
  new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10);

const createDatedRecord: Record<
  string,
  (
    medplum: MockClient,
    title: string,
    date: string,
    source?: string,
  ) => Promise<unknown>
> = {
  [GOALS]: (medplum, title, startDate, source) =>
    createGoal(medplum, {
      description: { text: title },
      startDate,
      meta: { source },
    }),
  [REFERRALS_AND_ORDERS]: (medplum, title, authoredOn, source) =>
    createServiceRequest(medplum, {
      code: { text: title },
      authoredOn,
      meta: { source },
    }),
  [CARE_TEAM]: (medplum, title, start, source) =>
    createCareTeam(medplum, {
      period: { start },
      participant: [takePartAsClinician(title, title, "Clinician")],
      meta: { source },
    }),
};

const NEW_TABS = [GOALS, REFERRALS_AND_ORDERS, CARE_TEAM];

describe("Care plans: goals, referrals and orders, and care team", () => {
  it("lists the patient's goals, newest start first and then those with no start, each with its source, who set it, its status and progress, and its dates", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createEleanorsCareRecords(medplum);
    await createGoal(medplum, {
      description: { text: "Sleep through the night" },
    });
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, GOALS);

    const cards = await listPlanCards(panel, GOALS);
    expect(cards.map((card) => readCard(card, GOALS))).toEqual([
      {
        byline: `${oakDermatology.name} · Dr. Mira Synthetic`,
        status: "Active",
        title: "Fewer eczema flare-ups",
      },
      {
        byline: `${mapleDental.name} · Dr. Lena Synthetic`,
        status: "Completed",
        title: "Floss once a day",
      },
      { byline: undefined, status: "Active", title: "Sleep through the night" },
    ]);
    expect(within(cards[0]).getByTestId(`${GOALS}-record-title`).tagName).toBe(
      "H2",
    );
    expect(
      within(cards[0]).getByTestId(`${GOALS}-record-achievement`),
    ).toHaveTextContent("In progress");
    expect(
      within(cards[2]).queryByTestId(`${GOALS}-record-achievement`),
    ).not.toBeInTheDocument();
    expect(
      within(cards[0]).getByTestId(`${GOALS}-record-dates`),
    ).toHaveTextContent(
      `StartedOctober 20, 2026TargetEczema flare-ups: One flare-up a month · By January 20, 2027Source${oakDermatology.name}ReceivedOctober 28, 2026`,
    );
    expect(within(panel).getByTestId(`${GOALS}-count`)).toHaveTextContent(
      "3 records shown",
    );
  });

  it("lists a goal of every status but one entered in error", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    const statuses = Object.values(GOAL_LIFECYCLE_STATUS);
    for (const [index, lifecycleStatus] of statuses.entries()) {
      await createGoal(medplum, {
        lifecycleStatus,
        description: { text: lifecycleStatus },
        startDate: `2026-0${index + 1}-01`,
      });
    }
    renderCarePlans(medplum);

    const panel = await openTab(user, GOALS);

    await waitFor(async () =>
      expect(await listTitles(panel, GOALS)).toEqual(
        statuses
          .filter((status) => status !== GOAL_LIFECYCLE_STATUS.ENTERED_IN_ERROR)
          .toReversed(),
      ),
    );
  });

  it("lists the patient's referrals and orders, newest first, each with its source, who asked, its status, its dates and the patient's instructions", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createEleanorsCareRecords(medplum);
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, REFERRALS_AND_ORDERS);

    const cards = await listPlanCards(panel, REFERRALS_AND_ORDERS);
    expect(cards.map((card) => readCard(card, REFERRALS_AND_ORDERS))).toEqual([
      {
        byline: `${oakDermatology.name} · Dr. Mira Synthetic`,
        status: "Open",
        title: "Referral to an allergy clinic for patch testing",
      },
      {
        byline: `${mapleDental.name} · Dr. Lena Synthetic`,
        status: "Completed",
        title: "Dental X-rays",
      },
    ]);
    expect(
      within(cards[0]).getByTestId(
        `${REFERRALS_AND_ORDERS}-record-instruction`,
      ),
    ).toHaveTextContent("The allergy clinic will call you to book a visit.");
    expect(
      within(cards[0]).getByTestId(`${REFERRALS_AND_ORDERS}-record-dates`),
    ).toHaveTextContent(
      `RequestedOctober 20, 2026Performed byAllergy clinicSource${oakDermatology.name}ReceivedOctober 28, 2026`,
    );
  });

  it("names the clinic once when the clinic itself asked for the referral", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createRecordSources(medplum, [oakDermatology]);
    await createServiceRequest(medplum, {
      code: { text: "Patch testing" },
      requester: {
        ...referenceTo(RESOURCE_TYPE.ORGANIZATION, "oak"),
        display: oakDermatology.name,
      },
      meta: { source: oakDermatology.address },
    });
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, REFERRALS_AND_ORDERS);

    const [card] = await listPlanCards(panel, REFERRALS_AND_ORDERS);
    await waitFor(() =>
      expect(readCard(card, REFERRALS_AND_ORDERS).byline).toBe(
        oakDermatology.name,
      ),
    );
  });

  it("names the clinic once when whoever set the goal has the clinic's name", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createRecordSources(medplum, [oakDermatology]);
    await createGoal(medplum, {
      description: { text: "Fewer eczema flare-ups" },
      expressedBy: {
        ...referenceTo(RESOURCE_TYPE.PRACTITIONER_ROLE, "oak-front-desk"),
        display: oakDermatology.name,
      },
      meta: { source: oakDermatology.address },
    });
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, GOALS);

    const [card] = await listPlanCards(panel, GOALS);
    await waitFor(() =>
      expect(readCard(card, GOALS).byline).toBe(oakDermatology.name),
    );
  });

  it("leaves out a draft, a request entered in error, and one only proposed or offered as an option, and lists every other status and intent", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    const requests = [
      [
        "Draft order",
        SERVICE_REQUEST_STATUS.DRAFT,
        SERVICE_REQUEST_INTENT.ORDER,
      ],
      [
        "Mistaken order",
        SERVICE_REQUEST_STATUS.ENTERED_IN_ERROR,
        SERVICE_REQUEST_INTENT.ORDER,
      ],
      [
        "Proposed referral",
        SERVICE_REQUEST_STATUS.ACTIVE,
        SERVICE_REQUEST_INTENT.PROPOSAL,
      ],
      [
        "Optional test",
        SERVICE_REQUEST_STATUS.ACTIVE,
        SERVICE_REQUEST_INTENT.OPTION,
      ],
      [
        "Physiotherapy",
        SERVICE_REQUEST_STATUS.ON_HOLD,
        SERVICE_REQUEST_INTENT.PLAN,
      ],
      [
        "Blood test",
        SERVICE_REQUEST_STATUS.REVOKED,
        SERVICE_REQUEST_INTENT.ORIGINAL_ORDER,
      ],
      [
        "Skin swab",
        SERVICE_REQUEST_STATUS.UNKNOWN,
        SERVICE_REQUEST_INTENT.REFLEX_ORDER,
      ],
      [
        "Diet advice",
        SERVICE_REQUEST_STATUS.COMPLETED,
        SERVICE_REQUEST_INTENT.DIRECTIVE,
      ],
      [
        "Allergy test",
        SERVICE_REQUEST_STATUS.ACTIVE,
        SERVICE_REQUEST_INTENT.FILLER_ORDER,
      ],
      [
        "Repeat test",
        SERVICE_REQUEST_STATUS.ACTIVE,
        SERVICE_REQUEST_INTENT.INSTANCE_ORDER,
      ],
    ] as const;
    for (const [index, [title, status, intent]] of requests.entries()) {
      await createServiceRequest(medplum, {
        code: { text: title },
        status,
        intent,
        authoredOn: `2026-${String(index + 1).padStart(2, "0")}-01`,
      });
    }
    renderCarePlans(medplum);

    const panel = await openTab(user, REFERRALS_AND_ORDERS);

    await waitFor(async () =>
      expect(await listTitles(panel, REFERRALS_AND_ORDERS)).toEqual([
        "Repeat test",
        "Allergy test",
        "Diet advice",
        "Skin swab",
        "Blood test",
        "Physiotherapy",
      ]),
    );
    expect(
      (await listPlanCards(panel, REFERRALS_AND_ORDERS)).map(
        (card) => readCard(card, REFERRALS_AND_ORDERS).status,
      ),
    ).toEqual([
      "Open",
      "Open",
      "Completed",
      "Status unknown",
      "Canceled",
      "On hold",
    ]);
  });

  it("lists Dr. Mira Chen at Oak Dermatology and Dr. Lena Park at Maple Dental on the care team, each with their role, and not the patient", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createEleanorsCareRecords(medplum);
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, CARE_TEAM);

    const cards = await listPlanCards(panel, CARE_TEAM);
    expect(cards.map(readMemberCard)).toEqual([
      {
        byline: `${oakDermatology.name} · Dermatologist`,
        name: "Dr. Mira Synthetic",
      },
      { byline: `${mapleDental.name} · Dentist`, name: "Dr. Lena Synthetic" },
    ]);
    expect(
      within(cards[0]).getByTestId(`${CARE_TEAM}-record-title`).tagName,
    ).toBe("H2");
    expect(within(panel).getByTestId(`${CARE_TEAM}-count`)).toHaveTextContent(
      "2 records shown",
    );
  });

  it("lists the clinicians of active and suspended care teams and of teams with no status, and each clinician once per clinic", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    for (const status of [...Object.values(CARE_TEAM_STATUS), undefined]) {
      const identifier = status ?? "no-status";
      await createCareTeam(medplum, {
        status,
        participant: [
          takePartAsClinician(identifier, `Dr. ${identifier}`, "Clinician"),
          takePartAsClinician("mira", doctor.display, "Dermatologist"),
        ],
      });
    }
    answerAsServer(medplum);
    renderCarePlans(medplum);

    const panel = await openTab(user, CARE_TEAM);

    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM))
          .map((card) => readMemberCard(card).name)
          .toSorted(),
      ).toEqual([
        "Dr. Mira Synthetic",
        `Dr. ${CARE_TEAM_STATUS.ACTIVE}`,
        "Dr. no-status",
        `Dr. ${CARE_TEAM_STATUS.SUSPENDED}`,
      ]),
    );
  });

  it.each([
    [GOALS, "No separately recorded goals available"],
    [REFERRALS_AND_ORDERS, "No referrals or orders available"],
    [CARE_TEAM, "No care team members available"],
  ])(
    "says when the patient has nothing under %s",
    async (tabKey, emptyTitle) => {
      const user = userEvent.setup();
      renderCarePlans(await createPatientClient());

      await openTab(user, tabKey);

      expect(await screen.findByTestId(`${tabKey}-empty`)).toHaveTextContent(
        emptyTitle,
      );
    },
  );

  it("says there is no care team member when the patient's teams name no clinician", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createCareTeam(medplum, {
      participant: [{ member: createReference(HomerSimpson) }],
    });
    renderCarePlans(medplum);

    await openTab(user, CARE_TEAM);

    expect(await screen.findByTestId(`${CARE_TEAM}-empty`)).toBeInTheDocument();
  });

  it.each([
    [GOALS, "Fewer eczema flare-ups"],
    [REFERRALS_AND_ORDERS, "Referral to an allergy clinic for patch testing"],
    [CARE_TEAM, "Dr. Mira Synthetic"],
  ])(
    "narrows %s to the chosen source, and lists every record again for All sources",
    async (tabKey, oakTitle) => {
      const user = userEvent.setup();
      const medplum = await createPatientClient();
      await createEleanorsCareRecords(medplum);
      answerAsServer(medplum);
      renderCarePlans(medplum, openTabAddress(tabKey));
      const panel = screen.getByTestId(`${tabKey}-panel`);
      await waitFor(async () =>
        expect(await listTitles(panel, tabKey)).toHaveLength(2),
      );

      await chooseRecordSource(user, oakDermatology.name);

      await waitFor(async () =>
        expect(await listTitles(panel, tabKey)).toEqual([oakTitle]),
      );
      await chooseRecordSource(user, ALL_SOURCES);
      await waitFor(async () =>
        expect(await listTitles(panel, tabKey)).toHaveLength(2),
      );
    },
  );

  it.each([
    [GOALS, RESOURCE_TYPE.GOAL, "Fewer eczema flare-ups"],
    [
      REFERRALS_AND_ORDERS,
      RESOURCE_TYPE.SERVICE_REQUEST,
      "Referral to an allergy clinic for patch testing",
    ],
    [CARE_TEAM, RESOURCE_TYPE.CARE_TEAM, "Dr. Mira Synthetic"],
  ])(
    "shows an error when %s cannot be read, and lists them once the patient tries again",
    async (tabKey, resourceType, firstTitle) => {
      const user = userEvent.setup();
      const medplum = await createPatientClient();
      await createEleanorsCareRecords(medplum);
      let areRecordsReachable = false;
      answerAsServer(medplum, async (searchedType, searchRequest) => {
        if (
          isPatientSearch(resourceType)(searchedType, searchRequest) &&
          !areRecordsReachable
        ) {
          throw networkFailure();
        }
      });
      renderCarePlans(medplum, openTabAddress(tabKey));
      const panel = screen.getByTestId(`${tabKey}-panel`);

      expect(await screen.findByTestId("care-plans-error")).toHaveTextContent(
        constant.DEFAULT_ERROR_MESSAGE,
      );
      expect(
        await within(panel).findByTestId(`${tabKey}-unavailable`),
      ).toBeInTheDocument();
      areRecordsReachable = true;
      await user.click(getRetryButton());

      await waitFor(async () =>
        expect((await listTitles(panel, tabKey))[0]).toBe(firstTitle),
      );
      expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
    },
  );

  it.each(NEW_TABS)(
    "shows the newest page of %s first, and the older ones when the patient asks for more",
    async (tabKey) => {
      const user = userEvent.setup();
      const medplum = await createPatientClient();
      const recordCount = constant.SEARCH_PAGE_SIZE + 1;
      for (let index = 0; index < recordCount; index += 1) {
        await createDatedRecord[tabKey](
          medplum,
          `Record ${index + 1}`,
          dayAfterStart(index),
        );
      }
      renderCarePlans(medplum, openTabAddress(tabKey));
      const panel = screen.getByTestId(`${tabKey}-panel`);
      expect(await listPlanCards(panel, tabKey)).toHaveLength(
        constant.SEARCH_PAGE_SIZE,
      );

      await user.click(within(panel).getByTestId(`${tabKey}-more`));

      await waitFor(async () =>
        expect(await listPlanCards(panel, tabKey)).toHaveLength(recordCount),
      );
      const titles = await listTitles(panel, tabKey);
      expect(titles[0]).toBe(`Record ${recordCount}`);
      expect(titles.at(-1)).toBe("Record 1");
      expect(
        within(panel).queryByTestId(`${tabKey}-more`),
      ).not.toBeInTheDocument();
    },
  );

  it.each(NEW_TABS)(
    "keeps the chosen source when the patient asks for more under %s",
    async (tabKey) => {
      const user = userEvent.setup();
      const medplum = await createPatientClient();
      await createRecordSources(medplum, [oakDermatology, mapleDental]);
      const recordCount = constant.SEARCH_PAGE_SIZE + 1;
      for (let index = 0; index < recordCount; index += 1) {
        await createDatedRecord[tabKey](
          medplum,
          `Skin record ${index + 1}`,
          dayAfterStart(index),
          oakDermatology.address,
        );
      }
      await createDatedRecord[tabKey](
        medplum,
        "Dental record",
        "2019-06-01",
        mapleDental.address,
      );
      answerAsServer(medplum);
      renderCarePlans(medplum, openTabAddress(tabKey));
      const panel = screen.getByTestId(`${tabKey}-panel`);
      await listPlanCards(panel, tabKey);
      await chooseRecordSource(user, oakDermatology.name);
      await waitFor(async () =>
        expect((await listTitles(panel, tabKey))[0]).toBe(
          `Skin record ${recordCount}`,
        ),
      );

      await user.click(within(panel).getByTestId(`${tabKey}-more`));

      await waitFor(async () =>
        expect(await listPlanCards(panel, tabKey)).toHaveLength(recordCount),
      );
      expect(await listTitles(panel, tabKey)).not.toContain("Dental record");
    },
  );

  it.each(NEW_TABS)(
    "keeps the %s already listed when the next page cannot be read, and reads that page when the patient tries again",
    async (tabKey) => {
      const user = userEvent.setup();
      const medplum = await createPatientClient();
      const recordCount = constant.SEARCH_PAGE_SIZE + 1;
      for (let index = 0; index < recordCount; index += 1) {
        await createDatedRecord[tabKey](
          medplum,
          `Record ${index + 1}`,
          dayAfterStart(index),
        );
      }
      let isNextPageReachable = true;
      answerAsServer(medplum, async () => {
        if (!isNextPageReachable) {
          throw networkFailure();
        }
      });
      renderCarePlans(medplum, openTabAddress(tabKey));
      const panel = screen.getByTestId(`${tabKey}-panel`);
      expect(await listPlanCards(panel, tabKey)).toHaveLength(
        constant.SEARCH_PAGE_SIZE,
      );
      isNextPageReachable = false;

      await user.click(within(panel).getByTestId(`${tabKey}-more`));

      expect(await screen.findByTestId("care-plans-error")).toHaveTextContent(
        constant.DEFAULT_ERROR_MESSAGE,
      );
      expect(await listPlanCards(panel, tabKey)).toHaveLength(
        constant.SEARCH_PAGE_SIZE,
      );
      expect(
        within(panel).queryByTestId(`${tabKey}-unavailable`),
      ).not.toBeInTheDocument();
      isNextPageReachable = true;
      await user.click(getRetryButton());

      await waitFor(async () =>
        expect(await listPlanCards(panel, tabKey)).toHaveLength(recordCount),
      );
      expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
    },
  );

  it.each(NEW_TABS)(
    "shows only the signed-in patient's records under %s",
    async (tabKey) => {
      const medplum = await createPatientClient();
      const otherPatient = await medplum.createResource<Patient>({
        resourceType: RESOURCE_TYPE.PATIENT,
        name: [{ given: ["Harper"], family: "Synthetic" }],
      });
      await createDatedRecord[tabKey](medplum, "Own record", "2026-10-20");
      const otherRecord = (await createDatedRecord[tabKey](
        medplum,
        "Another patient's record",
        "2026-10-21",
      )) as WithId<Goal | ServiceRequest | CareTeam>;
      await medplum.updateResource({
        ...otherRecord,
        subject: createReference(otherPatient),
      } as Goal | ServiceRequest | CareTeam);

      renderCarePlans(medplum, openTabAddress(tabKey));

      const panel = screen.getByTestId(`${tabKey}-panel`);
      await waitFor(async () =>
        expect(await listTitles(panel, tabKey)).toEqual(["Own record"]),
      );
    },
  );

  it("reads the next page of care teams on its own when a page names no clinician, saying it is loading meanwhile and asking only once, and lists the clinicians it finds", async () => {
    const medplum = await createPatientClient();
    await createCareTeam(medplum, {
      period: { start: "2019-06-01" },
      participant: [
        takePartAsClinician("mira", doctor.display, "Dermatologist"),
      ],
    });
    for (let index = 0; index < constant.SEARCH_PAGE_SIZE; index += 1) {
      await createCareTeam(medplum, {
        period: { start: dayAfterStart(index) },
        participant: [{ member: createReference(HomerSimpson) }],
      });
    }
    let nextPageRequestCount = 0;
    let answerNextPage = () => {};
    const nextPageAnswer = new Promise<void>((resolve) => {
      answerNextPage = resolve;
    });
    answerAsServer(medplum, async (resourceType, searchRequest) => {
      if (
        resourceType === RESOURCE_TYPE.CARE_TEAM &&
        (searchRequest.offset ?? 0) > 0
      ) {
        nextPageRequestCount += 1;
        await nextPageAnswer;
      }
    });
    renderCarePlans(medplum, openTabAddress(CARE_TEAM));
    const panel = screen.getByTestId(`${CARE_TEAM}-panel`);
    await waitFor(() => expect(nextPageRequestCount).toBe(1));

    expect(
      within(panel).getByTestId(`${CARE_TEAM}-loading`),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByTestId(`${CARE_TEAM}-empty`),
    ).not.toBeInTheDocument();
    answerNextPage();

    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM)).map(
          (card) => readMemberCard(card).name,
        ),
      ).toEqual(["Dr. Mira Synthetic"]),
    );
    expect(
      within(panel).queryByTestId(`${CARE_TEAM}-more`),
    ).not.toBeInTheDocument();
    expect(nextPageRequestCount).toBe(1);
  });

  it("lists each clinician once when React draws the page twice, as main.tsx's StrictMode does, though the care team reads its next page on its own", async () => {
    const medplum = await createPatientClient();
    await createCareTeam(medplum, {
      period: { start: "2019-06-01" },
      participant: [
        takePartAsClinician("mira", doctor.display, "Dermatologist"),
      ],
    });
    for (let index = 0; index < constant.SEARCH_PAGE_SIZE; index += 1) {
      await createCareTeam(medplum, {
        period: { start: dayAfterStart(index) },
        participant: [{ member: createReference(HomerSimpson) }],
      });
    }
    const searches = answerAsServer(medplum);
    const listNextPageSearches = () =>
      searches.mock.calls.filter(
        ([resourceType, query]) =>
          resourceType === RESOURCE_TYPE.CARE_TEAM &&
          (readSearchRequest(medplum, resourceType, query).offset ?? 0) > 0,
      );
    renderCarePlans(medplum, openTabAddress(CARE_TEAM), StrictMode);
    const panel = screen.getByTestId(`${CARE_TEAM}-panel`);
    await waitFor(() => expect(listNextPageSearches()).toHaveLength(1));

    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM)).map(
          (card) => readMemberCard(card).name,
        ),
      ).toEqual(["Dr. Mira Synthetic"]),
    );
    expect(listNextPageSearches()).toHaveLength(1);
  });

  it("says the care team could not be loaded when the next page it reads on its own fails, and lists it once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createCareTeam(medplum, {
      period: { start: "2019-06-01" },
      participant: [
        takePartAsClinician("mira", doctor.display, "Dermatologist"),
      ],
    });
    for (let index = 0; index < constant.SEARCH_PAGE_SIZE; index += 1) {
      await createCareTeam(medplum, {
        period: { start: dayAfterStart(index) },
        participant: [{ member: createReference(HomerSimpson) }],
      });
    }
    let isNextPageReachable = false;
    answerAsServer(medplum, async (searchedType, searchRequest) => {
      if (
        searchedType === RESOURCE_TYPE.CARE_TEAM &&
        (searchRequest.offset ?? 0) > 0 &&
        !isNextPageReachable
      ) {
        throw networkFailure();
      }
    });
    renderCarePlans(medplum, openTabAddress(CARE_TEAM));
    const panel = screen.getByTestId(`${CARE_TEAM}-panel`);

    expect(
      await within(panel).findByTestId(`${CARE_TEAM}-unavailable`),
    ).toBeInTheDocument();
    expect(screen.getByTestId("care-plans-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    isNextPageReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM)).map(
          (card) => readMemberCard(card).name,
        ),
      ).toEqual(["Dr. Mira Synthetic"]),
    );
    expect(screen.queryByTestId("care-plans-error")).not.toBeInTheDocument();
  });

  it("leaves out a clinician whose part on the team ended the day before once the page draws the care team again after midnight, without a reload", async () => {
    showDatesInChicago();
    receiveRecordsAt("2026-11-30T18:00:00.000Z");
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createCareTeam(medplum, {
      participant: [
        {
          ...takePartAsClinician("mira", doctor.display, "Dermatologist"),
          period: { end: "2026-11-30" },
        },
        takePartAsClinician("lena", dentist.display, "Dentist"),
      ],
    });
    renderCarePlans(medplum, openTabAddress(CARE_TEAM));
    const panel = screen.getByTestId(`${CARE_TEAM}-panel`);
    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM)).map(
          (card) => readMemberCard(card).name,
        ),
      ).toEqual(["Dr. Mira Synthetic", "Dr. Lena Synthetic"]),
    );

    vi.setSystemTime("2026-12-01T18:00:00.000Z");
    await openTab(user, GOALS);
    await openTab(user, CARE_TEAM);

    await waitFor(async () =>
      expect(
        (await listPlanCards(panel, CARE_TEAM)).map(
          (card) => readMemberCard(card).name,
        ),
      ).toEqual(["Dr. Lena Synthetic"]),
    );
  });

  it("reaches goals, referrals and orders, and the care team with the keyboard, and keeps the open tab in the address", async () => {
    const user = userEvent.setup();
    const medplum = await createPatientClient();
    await createEleanorsCareRecords(medplum);
    answerAsServer(medplum);
    const router = renderCarePlans(medplum);
    const currentTab = screen.getByTestId(`${CURRENT_PLANS}-tab`);
    for (
      let step = 0;
      step < 20 && document.activeElement !== currentTab;
      step += 1
    ) {
      await user.tab();
    }
    expect(currentTab).toHaveFocus();

    for (const tabKey of [PAST_PLANS, GOALS, REFERRALS_AND_ORDERS, CARE_TEAM]) {
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: "ArrowRight",
        keyCode: ARROW_RIGHT_KEY_CODE,
      });
      expect(screen.getByTestId(`${tabKey}-tab`)).toHaveFocus();
      expect(screen.getByTestId(`${tabKey}-tab`)).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(router.state.location.search).toBe(
        `?${new URLSearchParams({ [ROUTE_SEARCH_PARAMETER.TAB]: tabKey })}`,
      );
    }
    expect(
      await listTitles(screen.getByTestId(`${CARE_TEAM}-panel`), CARE_TEAM),
    ).toEqual(["Dr. Mira Synthetic", "Dr. Lena Synthetic"]);
  });
});
