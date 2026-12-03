import { createReference } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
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
import { describe, expect, it } from "vitest";

import constant from "../../constants";
import {
  CARE_PLAN_ACTIVITY_STATUS,
  CARE_PLAN_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
} from "../../constants/fhir";
import routes from "../../constants/routes";
import { CarePlanListProvider, RecordSourceProvider } from "../../providers";
import {
  createCarePlan,
  createRecordSources,
  doctor,
  mapleDental,
  networkFailure,
  oakDermatology,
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

const CURRENT_PLANS = "current-plans";
const PAST_PLANS = "past-plans";
const dentist = { display: "Dr. Lena Synthetic" };
const ENTER_KEY_CODE = 13;

const renderCarePlans = (
  medplum: MockClient,
  path: InitialEntry = routes.CARE_PLANS,
) => {
  const router = createMemoryRouter(
    [
      {
        path: routes.CARE_PLANS,
        element: (
          <CarePlanListProvider>
            <CarePlans />
          </CarePlanListProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <TestProviders medplum={medplum}>
      <RecordSourceProvider>
        <RouterProvider router={router} />
      </RecordSourceProvider>
    </TestProviders>,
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
  it("shows whose record it is, the title, and a tab for current and for past plans with current plans open", async () => {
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
      [CURRENT_PLANS, PAST_PLANS].map(
        (tabKey) => screen.getByTestId(`${tabKey}-tab`).textContent,
      ),
    ).toEqual(["Current plans", "Past plans"]);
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
