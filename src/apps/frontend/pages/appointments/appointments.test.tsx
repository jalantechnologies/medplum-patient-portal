import {
  createReference,
  getReferenceString,
  isResource,
  Operator,
  tryParseReference,
  type SearchRequest,
} from "@medplum/core";
import type {
  Appointment,
  AppointmentParticipant,
  Bundle,
  Location,
  Reference,
  ResourceType,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
} from "react-router";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
  SEARCH_ENTRY_MODE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import routes from "../../constants/routes";
import {
  AppointmentListProvider,
  PatientProvider,
  RecordSourceProvider,
} from "../../providers";
import {
  addListedOrganizations,
  createRecordSources,
  interceptSearches,
  mapleDental,
  networkFailure,
  newPatient,
  oakDermatology,
  RECEIVED_AT,
  readSearchRequest,
  receiveRecordsAt,
  searchAsServer,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import { ALL_SOURCES, chooseRecordSource } from "../../test-record-filter";
import { showDatesInChicago } from "../../test-time-zone";
import Appointments from "./appointments.page";

const UPCOMING = "upcoming";
const PAST_VISITS = "past-visits";
const MINUTE_IN_MILLISECONDS = 60 * 1000;
const homer = createReference(HomerSimpson);
const doctor = {
  reference: `${RESOURCE_TYPE.PRACTITIONER}/mira-chen`,
  display: "Dr. Mira Synthetic",
};
const dentist = {
  reference: `${RESOURCE_TYPE.PRACTITIONER}/lena-park`,
  display: "Dr. Lena Synthetic",
};

type User = ReturnType<typeof userEvent.setup>;

const isVisitPlaceInclude = ({
  resourceType,
  searchParam,
}: NonNullable<SearchRequest["include"]>[number]) =>
  resourceType === RESOURCE_TYPE.APPOINTMENT &&
  searchParam === SEARCH_PARAMETER.LOCATION;

const addVisitPlaces = async (
  medplum: MockClient,
  bundle: Bundle,
  searchRequest: SearchRequest,
): Promise<Bundle> => {
  if (!searchRequest.include?.some(isVisitPlaceInclude)) {
    return bundle;
  }
  const placeReferences = (bundle.entry ?? [])
    .flatMap(({ resource }) =>
      isResource<Appointment>(resource, RESOURCE_TYPE.APPOINTMENT)
        ? resource.participant.map(({ actor }) => actor)
        : [],
    )
    .filter(
      (actor): actor is Reference<Location> =>
        tryParseReference(actor)?.[0] === RESOURCE_TYPE.LOCATION,
    );
  const places = await Promise.all(
    placeReferences.map((reference) => medplum.readReference(reference)),
  );
  return {
    ...bundle,
    entry: [
      ...(bundle.entry ?? []),
      ...places.map((resource) => ({
        resource,
        search: { mode: SEARCH_ENTRY_MODE.INCLUDE },
      })),
    ],
  };
};

const answerVisitsAsServer = (
  medplum: MockClient,
  waitBefore: (
    resourceType: string,
    searchRequest: SearchRequest,
  ) => Promise<void> = async () => {},
  arePlacesReadable = true,
) =>
  interceptSearches(medplum, async (_, resourceType, query, options) => {
    const searchRequest = readSearchRequest(
      medplum,
      resourceType as ResourceType,
      query,
    );
    await waitBefore(resourceType, searchRequest);
    const bundle = await addListedOrganizations(
      medplum,
      await searchAsServer(medplum, resourceType, query, options),
      resourceType,
    );
    return arePlacesReadable
      ? addVisitPlaces(medplum, bundle, searchRequest)
      : bundle;
  });

const createPlace = (
  medplum: MockClient,
  name: string,
  line: string,
): Promise<Location> =>
  medplum.createResource<Location>({
    resourceType: RESOURCE_TYPE.LOCATION,
    name,
    address: { line: [line], city: "Austin", state: "TX" },
  });

const takePart = (
  actor: NonNullable<AppointmentParticipant["actor"]>,
): AppointmentParticipant => ({
  actor,
  status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
});

const createVisit = (
  medplum: MockClient,
  description: string,
  start: string | undefined,
  overrides: Partial<Appointment> = {},
): Promise<Appointment> =>
  medplum.createResource<Appointment>({
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    status: APPOINTMENT_STATUS.BOOKED,
    description,
    start,
    end:
      start &&
      new Date(
        new Date(start).getTime() + 30 * MINUTE_IN_MILLISECONDS,
      ).toISOString(),
    participant: [takePart(homer)],
    ...overrides,
  });

const createEleanorsVisits = async (medplum: MockClient) => {
  await createRecordSources(medplum, [oakDermatology, mapleDental]);
  const oakOffice = await createPlace(
    medplum,
    oakDermatology.name,
    "120 Example Lane",
  );
  const mapleOffice = await createPlace(
    medplum,
    mapleDental.name,
    "300 Placeholder Avenue",
  );
  const careReview = await createVisit(
    medplum,
    "Care review",
    "2026-11-03T16:30:00.000Z",
    {
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart(createReference(oakOffice)),
      ],
      patientInstruction:
        "Bring your medication list, insurance information, and questions.",
    },
  );
  const eczemaVisit = await createVisit(
    medplum,
    "Eczema visit",
    "2026-10-20T14:00:00.000Z",
    {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart(createReference(oakOffice)),
      ],
    },
  );
  const dentalCheckup = await createVisit(
    medplum,
    "Dental checkup",
    "2025-04-08T19:00:00.000Z",
    {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: mapleDental.address },
      participant: [
        takePart(homer),
        takePart(dentist),
        takePart(createReference(mapleOffice)),
      ],
    },
  );
  return { careReview, dentalCheckup, eczemaVisit };
};

const renderAppointments = (
  medplum: MockClient,
  path: InitialEntry = routes.APPOINTMENTS,
) => {
  const router = createMemoryRouter(
    [
      {
        path: routes.APPOINTMENTS,
        element: (
          <AppointmentListProvider>
            <Appointments />
          </AppointmentListProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <TestProviders medplum={medplum}>
      <PatientProvider>
        <RecordSourceProvider>
          <RouterProvider router={router} />
        </RecordSourceProvider>
      </PatientProvider>
    </TestProviders>,
  );
  return router;
};

const openTab = async (user: User, tabKey: string) => {
  await user.click(screen.getByTestId(`${tabKey}-tab`));
  return screen.getByTestId(`${tabKey}-panel`);
};

const listVisitCards = (panel: HTMLElement, tabKey: string) =>
  within(panel).findAllByTestId(`${tabKey}-record`);

const readCard = (card: HTMLElement, tabKey: string) => ({
  place: within(card).queryByTestId(`${tabKey}-record-place`)?.textContent,
  status: within(card).getByTestId(`${tabKey}-record-status`).textContent,
  title: within(card).getByTestId(`${tabKey}-record-title`).textContent,
  when: within(card).queryByTestId(`${tabKey}-record-when`)?.textContent,
});

const listVisitTitles = async (panel: HTMLElement, tabKey: string) =>
  (await listVisitCards(panel, tabKey)).map(
    (card) => readCard(card, tabKey).title,
  );

const getRetryButton = () =>
  within(screen.getByTestId("appointments-error-retry")).getByRole("button");

const findVisitSearch = (
  medplum: MockClient,
  calls: Parameters<MockClient["search"]>[],
  dateOperator: Operator,
) =>
  calls
    .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
    .map(([resourceType, query, options]) => ({
      options,
      searchRequest: readSearchRequest(medplum, resourceType, query),
    }))
    .find(({ searchRequest }) =>
      searchRequest.filters?.some(
        ({ code, operator }) =>
          code === SEARCH_PARAMETER.DATE && operator === dateOperator,
      ),
    );

describe("Appointments", () => {
  it("shows whose record it is, the title, and a tab for upcoming and for past visits with upcoming open", async () => {
    renderAppointments(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("appointments-record-owner")).toHaveTextContent(
      "Your record · Homer Simpson",
    );
    expect(screen.getByTestId("appointments")).toHaveTextContent(
      "AppointmentsUpcoming visits and past visits.",
    );
    expect(
      [UPCOMING, PAST_VISITS].map(
        (tabKey) => screen.getByTestId(`${tabKey}-tab`).textContent,
      ),
    ).toEqual(["Upcoming", "Past visits"]);
    expect(screen.getByTestId(`${UPCOMING}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByTestId(`${UPCOMING}-empty`)).toBeInTheDocument();
  });

  it("lists the care review under Upcoming as Scheduled, with its day and time in the patient's time zone, its clinician, its clinic and the clinic's address", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);

    renderAppointments(medplum);

    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING)).toEqual({
        place: `Dr. Mira Synthetic · ${oakDermatology.name} · 120 Example Lane, Austin, TX`,
        status: "Scheduled",
        title: "Care review",
        when: "November 3, 2026 · 10:30 AM Central Time",
      }),
    );
    expect(within(card).getByTestId(`${UPCOMING}-record-title`).tagName).toBe(
      "H2",
    );
    const title = screen.getByTestId("appointments-title");
    expect(title.tagName).toBe("H1");
    expect(title).toHaveTextContent(/^Appointments$/);
  });

  it("names the clinic once on a visit whose place could not be read and that names its place by the clinic's name, on its card and in its details", async () => {
    showDatesInChicago();
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z", {
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart({
          reference: `${RESOURCE_TYPE.LOCATION}/unreadable-office`,
          display: oakDermatology.name,
        }),
      ],
    });
    answerVisitsAsServer(medplum, async () => {}, false);

    renderAppointments(medplum);

    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        `Dr. Mira Synthetic · ${oakDermatology.name}`,
      ),
    );
    await user.click(within(card).getByTestId(`${UPCOMING}-record-view`));
    const details = within(
      await screen.findByTestId("appointment-dialog"),
    ).getByTestId("appointment-details");
    expect(
      Array.from(details.children, ({ textContent }) => textContent),
    ).toEqual([
      "Patient",
      "Homer Simpson",
      "Visit",
      "Care review",
      "When",
      "November 3, 2026 · 10:30 AM Central Time",
      "Provider",
      "Dr. Mira Synthetic",
      "Clinic",
      oakDermatology.name,
    ]);
  });

  it("lists upcoming visits soonest first, and past visits newest first on their own tab", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    await createVisit(medplum, "Skin check", "2026-12-01T16:00:00.000Z");
    await createVisit(medplum, "Flu shot", "2026-10-01T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.FULFILLED,
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    expect(
      await listVisitTitles(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
    ).toEqual(["Care review", "Skin check"]);

    const pastPanel = await openTab(user, PAST_VISITS);

    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
      "Eczema visit",
      "Flu shot",
      "Dental checkup",
    ]);
    expect(
      readCard((await listVisitCards(pastPanel, PAST_VISITS))[0], PAST_VISITS)
        .status,
    ).toBe("Completed");
  });

  it("places a visit by its time, not its status: a canceled visit next week is upcoming, and a booked visit that has passed is past, each as the clinic recorded it", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createVisit(medplum, "Patch test", "2026-11-04T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.CANCELLED,
    });
    await createVisit(medplum, "Skin check", "2026-10-27T15:00:00.000Z");
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    const [upcomingCard] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    expect(readCard(upcomingCard, UPCOMING)).toMatchObject({
      status: "Canceled",
      title: "Patch test",
    });

    const [pastCard] = await listVisitCards(
      await openTab(user, PAST_VISITS),
      PAST_VISITS,
    );
    expect(readCard(pastCard, PAST_VISITS)).toMatchObject({
      status: "Scheduled",
      title: "Skin check",
    });
  });

  it("leaves out a visit entered in error, a visit with no start, and another patient's visit, on both tabs", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z");
    await createVisit(medplum, "Eczema visit", "2026-10-20T14:00:00.000Z");
    for (const [title, start] of [
      ["Mistaken future visit", "2026-11-05T16:00:00.000Z"],
      ["Mistaken past visit", "2026-10-05T16:00:00.000Z"],
    ]) {
      await createVisit(medplum, title, start, {
        status: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
      });
    }
    await createVisit(medplum, "Proposed visit", undefined, {
      status: APPOINTMENT_STATUS.PROPOSED,
    });
    const otherPatient = await medplum.createResource(newPatient);
    for (const start of [
      "2026-11-06T16:00:00.000Z",
      "2026-10-06T16:00:00.000Z",
    ]) {
      await createVisit(medplum, "Another patient's visit", start, {
        participant: [takePart(createReference(otherPatient))],
      });
    }
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    expect(
      await listVisitTitles(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
    ).toEqual(["Care review"]);
    expect(
      await listVisitTitles(await openTab(user, PAST_VISITS), PAST_VISITS),
    ).toEqual(["Eczema visit"]);
  });

  it("asks Medplum for the patient's own visits, other than those entered in error, split at the moment it asks, with each visit's place, and without its cache", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");
    renderAppointments(medplum);
    await screen.findByTestId(`${UPCOMING}-empty`);
    await openTab(user, PAST_VISITS);
    await screen.findByTestId(`${PAST_VISITS}-empty`);

    for (const dateOperator of [
      Operator.GREATER_THAN_OR_EQUALS,
      Operator.LESS_THAN,
    ]) {
      const visitSearch = findVisitSearch(
        medplum,
        search.mock.calls,
        dateOperator,
      );
      expect(visitSearch?.searchRequest.filters).toEqual(
        expect.arrayContaining([
          {
            code: SEARCH_PARAMETER.PATIENT,
            operator: Operator.EQUALS,
            value: getReferenceString(HomerSimpson),
          },
          {
            code: SEARCH_PARAMETER.STATUS,
            operator: Operator.NOT,
            value: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
          },
          {
            code: SEARCH_PARAMETER.DATE,
            operator: dateOperator,
            value: RECEIVED_AT,
          },
        ]),
      );
      expect(visitSearch?.searchRequest.include).toEqual([
        {
          resourceType: RESOURCE_TYPE.APPOINTMENT,
          searchParam: SEARCH_PARAMETER.LOCATION,
        },
      ]);
      expect(visitSearch?.options).toEqual(
        expect.objectContaining({ cache: "reload" }),
      );
    }
  });

  it("sends one search for each tab, and none for visits with no start, which neither tab can list", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");
    renderAppointments(medplum);
    await screen.findByTestId(`${UPCOMING}-empty`);
    await openTab(user, PAST_VISITS);
    await screen.findByTestId(`${PAST_VISITS}-empty`);

    const visitSearches = search.mock.calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
      .map(([resourceType, query]) =>
        readSearchRequest(medplum, resourceType, query),
      );
    expect(visitSearches).toHaveLength(2);
    for (const visitSearch of visitSearches) {
      expect(visitSearch.filters).toContainEqual({
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.MISSING,
        value: String(false),
      });
    }
  });

  it("lists every upcoming visit, past the first page, soonest first", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    const mapleOffice = await createPlace(
      medplum,
      mapleDental.name,
      "300 Placeholder Avenue",
    );
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2026, 10, 1 + index, 15)).toISOString(),
        index === 0
          ? {
              participant: [
                takePart(homer),
                takePart(createReference(mapleOffice)),
              ],
            }
          : {},
      );
    }
    answerVisitsAsServer(medplum);

    renderAppointments(medplum);

    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    await waitFor(async () =>
      expect(await listVisitCards(panel, UPCOMING)).toHaveLength(visitCount),
    );
    const cards = await listVisitCards(panel, UPCOMING);
    expect(readCard(cards[0], UPCOMING)).toMatchObject({
      place: "Maple Synthetic Dental · 300 Placeholder Avenue, Austin, TX",
      title: "Visit 1",
    });
    const titles = await listVisitTitles(panel, UPCOMING);
    expect(titles.at(-1)).toBe(`Visit ${visitCount}`);
    expect(screen.queryByTestId(`${UPCOMING}-more`)).not.toBeInTheDocument();
  });

  it("shows an error and no part of Upcoming when its second page cannot be read, and lists every visit once the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2026, 10, 1 + index, 15)).toISOString(),
      );
    }
    let isSecondPageReachable = false;
    answerVisitsAsServer(medplum, async (resourceType, searchRequest) => {
      const isSecondPage =
        resourceType === RESOURCE_TYPE.APPOINTMENT &&
        (searchRequest.offset ?? 0) > 0;
      if (isSecondPage && !isSecondPageReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum);

    const error = await screen.findByTestId("appointments-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    expect(within(panel).queryAllByTestId(`${UPCOMING}-record`)).toEqual([]);
    isSecondPageReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(await listVisitCards(panel, UPCOMING)).toHaveLength(visitCount),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("shows the newest page of past visits first, and the older ones when the patient asks for more, with each one's place", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oakOffice = await createPlace(
      medplum,
      oakDermatology.name,
      "120 Example Lane",
    );
    const mapleOffice = await createPlace(
      medplum,
      mapleDental.name,
      "300 Placeholder Avenue",
    );
    const pineOffice = await createPlace(
      medplum,
      "Pine Synthetic Family Clinic",
      "18 Demo Road",
    );
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    const choosePlace = (index: number) => {
      if (index === visitCount - 1) {
        return mapleOffice;
      }
      return index === 0 ? pineOffice : oakOffice;
    };
    for (let index = 0; index < visitCount; index += 1) {
      const place = choosePlace(index);
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
        {
          status: APPOINTMENT_STATUS.FULFILLED,
          participant: [takePart(homer), takePart(createReference(place))],
        },
      );
    }
    answerVisitsAsServer(medplum);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    const cards = await listVisitCards(panel, PAST_VISITS);
    for (const [card, title, place] of [
      [
        cards[0],
        `Visit ${visitCount}`,
        "Maple Synthetic Dental · 300 Placeholder Avenue, Austin, TX",
      ],
      [
        cards[1],
        `Visit ${visitCount - 1}`,
        "Oak Synthetic Dermatology · 120 Example Lane, Austin, TX",
      ],
      [
        cards[cards.length - 1],
        "Visit 1",
        "Pine Synthetic Family Clinic · 18 Demo Road, Austin, TX",
      ],
    ] as const) {
      expect(readCard(card, PAST_VISITS)).toMatchObject({ place, title });
    }
    expect(screen.queryByTestId(`${PAST_VISITS}-more`)).not.toBeInTheDocument();
  });

  it("keeps the past visits already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
        {
          status: APPOINTMENT_STATUS.FULFILLED,
        },
      );
    }
    let areVisitsReachable = true;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.APPOINTMENT && !areVisitsReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    areVisitsReachable = false;

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    expect(await screen.findByTestId("appointments-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      screen.queryByTestId(`${PAST_VISITS}-unavailable`),
    ).not.toBeInTheDocument();
    areVisitsReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("keeps the chosen source when the patient asks for more past visits", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Skin visit ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
        {
          status: APPOINTMENT_STATUS.FULFILLED,
          meta: { source: oakDermatology.address },
        },
      );
    }
    await createVisit(medplum, "Dental checkup", "2019-06-01T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: mapleDental.address },
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    await listVisitCards(panel, PAST_VISITS);
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(async () =>
      expect(
        readCard((await listVisitCards(panel, PAST_VISITS))[0], PAST_VISITS)
          .title,
      ).toBe(`Skin visit ${visitCount}`),
    );

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    expect(
      (await listVisitCards(panel, PAST_VISITS)).map(
        (card) => readCard(card, PAST_VISITS).title,
      ),
    ).not.toContain("Dental checkup");
  });

  it("narrows both tabs to the chosen source, keeps it in the address, and lists every visit again for All sources", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    await createVisit(medplum, "Cleaning", "2026-12-10T16:00:00.000Z", {
      meta: { source: mapleDental.address },
    });
    answerVisitsAsServer(medplum);
    const router = renderAppointments(medplum);
    const upcomingPanel = screen.getByTestId(`${UPCOMING}-panel`);
    await waitFor(async () =>
      expect(await listVisitCards(upcomingPanel, UPCOMING)).toHaveLength(2),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(async () =>
      expect(await listVisitTitles(upcomingPanel, UPCOMING)).toEqual([
        "Care review",
      ]),
    );
    expect(router.state.location.search).toMatch(/source=/);
    const pastPanel = await openTab(user, PAST_VISITS);
    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
      "Eczema visit",
    ]);

    await chooseRecordSource(user, ALL_SOURCES);

    await waitFor(async () =>
      expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
        "Eczema visit",
        "Dental checkup",
      ]),
    );
  });

  it("opens a visit's details and preparation, and closes it, keeping the address in step", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { careReview } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(medplum);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );

    await user.click(within(card).getByTestId(`${UPCOMING}-record-view`));

    const dialog = await screen.findByTestId("appointment-dialog");
    expect(dialog).toHaveAccessibleName("Appointment details");
    expect(within(dialog).getByTestId("appointment-status").textContent).toBe(
      "Scheduled",
    );
    const details = within(dialog).getByTestId("appointment-details");
    expect(details.tagName).toBe("DL");
    expect(
      Array.from(details.children, ({ textContent }) => textContent),
    ).toEqual([
      "Patient",
      "Homer Simpson",
      "Visit",
      "Care review",
      "When",
      "November 3, 2026 · 10:30 AM Central Time",
      "Provider",
      "Dr. Mira Synthetic",
      "Clinic",
      oakDermatology.name,
      "Location",
      "120 Example Lane, Austin, TX",
      "Preparation",
      "Bring your medication list, insurance information, and questions.",
    ]);
    expect(router.state.location.search).toBe(`?visit=${careReview.id}`);

    await user.click(within(dialog).getByTestId("appointment-close"));

    await waitFor(() =>
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe("");
  });

  it("opens Upcoming with the visit the address names, as Home's next visit does", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    const { careReview } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);

    renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${UPCOMING}&visit=${careReview.id}`,
    );

    expect(screen.getByTestId(`${UPCOMING}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitCare review",
    );
  });

  it("opens a past visit the address names on Past visits, and closes it with Escape, keeping the address in step", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${PAST_VISITS}&visit=${dentalCheckup.id}`,
    );
    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitDental checkup",
    );
    expect(screen.getByTestId(`${PAST_VISITS}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe(`?tab=${PAST_VISITS}`);
  });

  it("opens nothing for a visit the address names that is not on the open tab, and drops it from the address when the patient changes tab", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { eczemaVisit } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${UPCOMING}&visit=${eczemaVisit.id}`,
    );
    await listVisitCards(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING);
    expect(screen.queryByTestId("appointment-dialog")).not.toBeInTheDocument();

    const pastPanel = await openTab(user, PAST_VISITS);

    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toContain(
      "Eczema visit",
    );
    expect(router.state.location.search).toBe(`?tab=${PAST_VISITS}`);
    expect(screen.queryByTestId("appointment-dialog")).not.toBeInTheDocument();
  });

  it("says when the patient has no upcoming visits, and no past visits", async () => {
    const user = userEvent.setup();
    renderAppointments(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId(`${UPCOMING}-empty`)).toHaveTextContent(
      "No upcoming visits",
    );
    await openTab(user, PAST_VISITS);
    expect(await screen.findByTestId(`${PAST_VISITS}-empty`)).toHaveTextContent(
      "No past visits",
    );
  });

  it.each([
    [UPCOMING, Operator.GREATER_THAN_OR_EQUALS, "Care review"],
    [PAST_VISITS, Operator.LESS_THAN, "Eczema visit"],
  ])(
    "shows an error when the %s visits cannot be read, and lists them once the patient tries again",
    async (tabKey, dateOperator, firstTitle) => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createEleanorsVisits(medplum);
      let areVisitsReachable = false;
      answerVisitsAsServer(medplum, async (resourceType, searchRequest) => {
        const isTabSearch = searchRequest.filters?.some(
          ({ code, operator }) =>
            code === SEARCH_PARAMETER.DATE && operator === dateOperator,
        );
        if (
          resourceType === RESOURCE_TYPE.APPOINTMENT &&
          isTabSearch &&
          !areVisitsReachable
        ) {
          throw networkFailure();
        }
      });
      renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${tabKey}`);

      const error = await screen.findByTestId("appointments-error");
      expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      areVisitsReachable = true;
      await user.click(getRetryButton());

      expect(
        (
          await listVisitTitles(screen.getByTestId(`${tabKey}-panel`), tabKey)
        )[0],
      ).toBe(firstTitle);
      expect(
        screen.queryByTestId("appointments-error"),
      ).not.toBeInTheDocument();
    },
  );

  it("lists the visits without their clinic and shows an error while the clinics cannot be read, and names the clinic once the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    let areSourcesReachable = false;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum);

    const error = await screen.findByTestId("appointments-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        "Dr. Mira Synthetic · 120 Example Lane, Austin, TX",
      ),
    );
    areSourcesReachable = true;
    await user.click(getRetryButton());

    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        `Dr. Mira Synthetic · ${oakDermatology.name} · 120 Example Lane, Austin, TX`,
      ),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("opens a visit's details with the keyboard", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    const detailsButton = within(card).getByTestId(`${UPCOMING}-record-view`);
    expect(detailsButton).toHaveAccessibleName(
      "Details & preparation: Care review",
    );

    for (
      let step = 0;
      step < 20 && document.activeElement !== detailsButton;
      step += 1
    ) {
      await user.tab();
    }
    expect(detailsButton).toHaveFocus();
    await user.keyboard("{Enter}");

    const dialog = await screen.findByTestId("appointment-dialog");
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement as HTMLElement),
    );
  });
});
