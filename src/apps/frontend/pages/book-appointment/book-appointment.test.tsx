import {
  badRequest,
  createReference,
  getReferenceString,
  Operator,
  OperationOutcomeError,
  toServiceTypeCodeableConcepts,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  Bundle,
  HealthcareService,
  Location,
  Organization,
  Parameters,
  Patient,
  Schedule,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { ApplicationErrorBoundary } from "../../components";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_TYPE,
  FIND_PARAMETER,
  RESOURCE_TYPE,
  SCHEDULING_OPERATION,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import {
  DAY_IN_MILLISECONDS,
  interceptSearches,
  networkFailure,
  readSearchRequest,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import { showDatesInChicago } from "../../test-time-zone";

type User = ReturnType<typeof userEvent.setup>;

interface Clinic {
  schedule: WithId<Schedule>;
  services: WithId<HealthcareService>[];
}

interface SchedulingAnswers {
  bookingAnswer?: "empty" | "lost";
  bookingFailures?: Error[];
  heldBooking?: Promise<void>;
  openTimeAnswers?: (() => Appointment[] | Error | Promise<Appointment[]>)[];
}

const theo: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-theo",
  name: [{ given: ["Theo"], family: "Synthetic" }],
};

const prepareTheoRecord = (medplum: MockClient, user: User) => {
  interceptSearches(medplum, async (search, resourceType) =>
    resourceType === RESOURCE_TYPE.PATIENT
      ? {
          resourceType: RESOURCE_TYPE.BUNDLE,
          type: BUNDLE_TYPE.SEARCHSET,
          entry: [HomerSimpson, theo].map((resource) => ({ resource })),
        }
      : search(),
  );
  return async () => {
    await user.click(await screen.findByTestId("patient-switcher"));
    const options = await screen.findAllByTestId(/^patient-option-/);
    const theoOption = options.find(({ textContent }) =>
      textContent?.startsWith("Theo Synthetic"),
    );
    if (!theoOption) {
      throw new Error("The switcher has no option for Theo");
    }
    await user.click(theoOption);
  };
};

const renderRoutes = (medplum: MockClient, path: string) => {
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

const startsAt = (daysAhead: number, hourInUtc: number): string => {
  const start = new Date(Date.now() + daysAhead * DAY_IN_MILLISECONDS);
  start.setUTCHours(hourInUtc, 0, 0, 0);
  return start.toISOString();
};

const FIRST_TIME = startsAt(2, 15);
const SECOND_TIME = startsAt(2, 16);

const createClinic = async (medplum: MockClient): Promise<Clinic> => {
  const oak = await medplum.createResource<Organization>({
    resourceType: RESOURCE_TYPE.ORGANIZATION,
    name: "Oak Synthetic Dermatology",
  });
  const place = await medplum.createResource<Location>({
    resourceType: RESOURCE_TYPE.LOCATION,
    name: "Oak Synthetic Dermatology",
    address: { line: ["120 Example Lane"], city: "Austin", state: "TX" },
  });
  const services = await Promise.all(
    ["Skin concern", "Follow-up review"].map((name) =>
      medplum.createResource<HealthcareService>({
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        active: true,
        name,
        providedBy: createReference(oak),
        location: [createReference(place)],
      }),
    ),
  );
  const schedule = await medplum.createResource<Schedule>({
    resourceType: RESOURCE_TYPE.SCHEDULE,
    active: true,
    actor: [
      {
        reference: getReferenceString({
          resourceType: RESOURCE_TYPE.PRACTITIONER,
          id: "mira",
        }),
        display: "Dr. Mira Synthetic",
      },
    ],
    serviceType: services.flatMap(toServiceTypeCodeableConcepts),
  });
  return { schedule, services };
};

const proposeAt = (clinic: Clinic, start: string): Appointment => ({
  resourceType: RESOURCE_TYPE.APPOINTMENT,
  status: APPOINTMENT_STATUS.PROPOSED,
  start,
  end: new Date(Date.parse(start) + 30 * 60 * 1000).toISOString(),
  serviceType: toServiceTypeCodeableConcepts(clinic.services[0]),
  participant: [
    {
      actor: clinic.schedule.actor[0],
      status: APPOINTMENT_PARTICIPANT_STATUS.NEEDS_ACTION,
    },
  ],
});

const answerScheduling = (
  medplum: MockClient,
  clinic: Clinic,
  answers: SchedulingAnswers = {},
) => {
  const openTimeAnswers = [...(answers.openTimeAnswers ?? [])];
  const bookingFailures = [...(answers.bookingFailures ?? [])];
  const bookedAppointments: WithId<Appointment>[] = [];
  const get = medplum.get.bind(medplum);
  const post = medplum.post.bind(medplum);
  const find = vi.spyOn(medplum, "get").mockImplementation(((url, options) => {
    if (!String(url).includes(SCHEDULING_OPERATION.FIND)) {
      return get(url, options);
    }
    const answerOpenTimes =
      (openTimeAnswers.length > 1
        ? openTimeAnswers.shift()
        : openTimeAnswers[0]) ??
      (() =>
        [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)));
    const answer = answerOpenTimes();
    if (answer instanceof Error) {
      return Promise.reject(answer);
    }
    return Promise.resolve(answer).then((appointments) => ({
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.SEARCHSET,
      entry: appointments.map((resource) => ({ resource })),
    }));
  }) as typeof medplum.get);
  const book = vi.spyOn(medplum, "post").mockImplementation((async (
    url,
    body,
    contentType,
    options,
  ) => {
    if (!String(url).includes(SCHEDULING_OPERATION.BOOK)) {
      return post(url, body, contentType, options);
    }
    await answers.heldBooking;
    const failure = bookingFailures.shift();
    if (failure) {
      throw failure;
    }
    if (answers.bookingAnswer === "empty") {
      return {
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
        entry: [],
      } satisfies Bundle;
    }
    const appointment = await medplum.createResource<Appointment>({
      ...readBooking(body),
      status: APPOINTMENT_STATUS.BOOKED,
    });
    bookedAppointments.push(appointment);
    if (answers.bookingAnswer === "lost") {
      throw networkFailure();
    }
    return {
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
      entry: [{ resource: appointment }],
    } satisfies Bundle;
  }) as typeof medplum.post);
  return { book, bookedAppointments, find };
};

const readBooking = (body: unknown): Appointment => {
  const [{ resource }] = (body as Parameters).parameter ?? [];
  return resource as Appointment;
};

const listBookings = (book: { mock: { calls: unknown[][] } }) =>
  book.mock.calls
    .filter(([url]) => String(url).includes(SCHEDULING_OPERATION.BOOK))
    .map(([, body]) => readBooking(body));

const getTimeField = () =>
  within(screen.getByTestId("booking-time")).getByRole("combobox");

const holdForever = () => new Promise<Appointment[]>(() => {});

const listFindAddresses = (find: { mock: { calls: unknown[][] } }) =>
  find.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes(SCHEDULING_OPERATION.FIND))
    .map((url) => new URL(url));

const chooseAnotherVisit = async (user: User) => {
  await user.click(screen.getByTestId("booking-visit"));
  await user.keyboard("{ArrowDown}{Enter}");
};

const chooseFirstTime = async (user: User) => {
  await waitFor(() =>
    expect(
      within(screen.getByTestId("booking-time")).queryByRole("combobox"),
    ).not.toHaveAttribute("aria-disabled", "true"),
  );
  await user.click(screen.getByTestId("booking-time"));
  await user.keyboard("{Enter}");
};

const openBookingDialog = async (user: User) => {
  await user.click(await screen.findByTestId("booking-choose-visit"));
  return screen.findByTestId("booking-dialog");
};

const reviewFirstTime = async (user: User) => {
  await openBookingDialog(user);
  await chooseFirstTime(user);
  await user.click(screen.getByTestId("booking-continue"));
  await screen.findByTestId("booking-review");
};

describe("Book an appointment", () => {
  it.each([
    ["Home", routes.HOME],
    ["Appointments", routes.APPOINTMENTS],
  ])("opens from %s on the account's own record", async (_, path) => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);

    renderRoutes(medplum, path);
    await user.click(await screen.findByTestId("book-appointment-link"));

    expect(await screen.findByTestId("book-appointment")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Book an appointment" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["Home", routes.HOME, "home-record-owner"],
    ["Appointments", routes.APPOINTMENTS, "appointments-record-owner"],
  ])(
    "offers no booking on %s of a dependent's record",
    async (_, path, recordOwnerTestIdentifier) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const chooseTheo = prepareTheoRecord(medplum, user);

      renderRoutes(medplum, path);
      expect(
        await screen.findByTestId("book-appointment-link"),
      ).toBeInTheDocument();
      await chooseTheo();

      await waitFor(() =>
        expect(screen.getByTestId(recordOwnerTestIdentifier)).toHaveTextContent(
          "Theo Synthetic",
        ),
      );
      expect(
        screen.queryByTestId("book-appointment-link"),
      ).not.toBeInTheDocument();
    },
  );

  it("says booking is for the account's own record when a dependent's record is open, and lists no clinician", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);
    const chooseTheo = prepareTheoRecord(medplum, user);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await screen.findByTestId("booking-clinician");
    await chooseTheo();

    expect(
      await screen.findByTestId("booking-own-record-only"),
    ).toHaveTextContent(
      "Booking is for your own record. Choose your own record in the header to book a visit.",
    );
    expect(screen.queryByTestId("booking-clinician")).not.toBeInTheDocument();
  });

  it("lists each clinician who takes bookings, with their clinic and kinds of visit", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    const [clinician] = await screen.findAllByTestId("booking-clinician");
    expect(clinician).toHaveTextContent(
      "Dr. Mira SyntheticOak Synthetic Dermatology · Skin concern, Follow-up reviewChoose a visit",
    );
    expect(
      within(clinician).getByTestId("booking-choose-visit"),
    ).toHaveAccessibleName("Choose a visit with Dr. Mira Synthetic");
  });

  it("offers no booking when no clinic publishes a schedule", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    expect(
      await screen.findByTestId("booking-no-clinicians"),
    ).toHaveTextContent("No clinic offers online booking yet.");
    expect(
      screen.queryByTestId("booking-choose-visit"),
    ).not.toBeInTheDocument();
  });

  it("says the clinicians could not be loaded, and lists them on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);
    let isFailing = true;
    interceptSearches(medplum, async (search, resourceType) => {
      if (isFailing && resourceType === RESOURCE_TYPE.SCHEDULE) {
        throw networkFailure();
      }
      return search();
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    const error = await screen.findByTestId("booking-clinicians-error");
    isFailing = false;
    await user.click(within(error).getByRole("button", { name: "Try again" }));

    expect(await screen.findByTestId("booking-clinician")).toBeInTheDocument();
    expect(
      screen.queryByTestId("booking-clinicians-error"),
    ).not.toBeInTheDocument();
  });

  it("books a chosen time for the account at the clinic's place, and shows it under Upcoming", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book, find } = answerScheduling(medplum, clinic);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);

    const [[findAddress]] = find.mock.calls.filter(([url]) =>
      String(url).includes(SCHEDULING_OPERATION.FIND),
    );
    expect(
      new URL(String(findAddress)).searchParams.get(FIND_PARAMETER.SCHEDULE),
    ).toBe(getReferenceString(clinic.schedule));
    expect(
      new URL(String(findAddress)).searchParams.get(
        FIND_PARAMETER.SERVICE_TYPE_REFERENCE,
      ),
    ).toBe(getReferenceString(clinic.services[0]));
    expect(screen.getByTestId("booking-review")).toHaveTextContent(
      "Dr. Mira Synthetic",
    );
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    const bookings = listBookings(book);
    expect(bookings).toHaveLength(1);
    const [booking] = bookings;
    expect(booking.start).toBe(FIRST_TIME);
    expect(booking.description).toBe("Skin concern");
    expect(booking.meta?.source).toBeUndefined();
    expect(booking.participant.map(({ actor }) => actor?.reference)).toEqual([
      clinic.schedule.actor[0].reference,
      getReferenceString(HomerSimpson),
      clinic.services[0].location?.[0]?.reference,
    ]);
    await user.click(screen.getByTestId("booking-view-appointments"));
    expect(
      await screen.findByTestId("upcoming-record-title"),
    ).toHaveTextContent("Skin concern");
    expect(screen.getByTestId("upcoming-record-place")).toHaveTextContent(
      "Dr. Mira Synthetic · Oak Synthetic Dermatology",
    );
  });

  it("asks for a time before the review, with focus on the time", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(screen.getByTestId("booking-time-error")).toHaveTextContent(
      "Choose a time",
    );
    expect(getTimeField()).toHaveFocus();
    expect(getTimeField()).toHaveAttribute("aria-invalid", "true");
    await chooseFirstTime(user);
    expect(getTimeField()).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByTestId("booking-review")).not.toBeInTheDocument();
  });

  it("refuses a time taken while the patient chose it, loads the open times again, and asks for another", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [
        new OperationOutcomeError(
          badRequest("Requested time slot is not available"),
        ),
      ],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-time-error")).toHaveTextContent(
      "That time was just taken. Choose another time.",
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
    expect(
      within(screen.getByTestId("booking-time")).getByRole("combobox"),
    ).toHaveFocus();
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));
    await user.click(await screen.findByTestId("booking-confirm"));
    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
  });

  it("says a booking failed, keeps the time chosen, and books it on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book } = answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    const error = await screen.findByTestId("booking-error");
    await user.click(within(error).getByRole("button", { name: "Try again" }));

    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
    expect(listBookings(book).map(({ start }) => start)).toEqual([
      FIRST_TIME,
      FIRST_TIME,
    ]);
  });

  it("keeps Confirm booking busy and the dialog open while a booking is sent, so a second press sends nothing more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    let releaseBooking = () => {};
    const heldBooking = new Promise<void>((resolve) => {
      releaseBooking = resolve;
    });
    const { book } = answerScheduling(medplum, await createClinic(medplum), {
      heldBooking,
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await user.click(screen.getByTestId("booking-confirm"));
    await user.keyboard("{Escape}");

    expect(screen.getByTestId("booking-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("booking-back")).toBeDisabled();
    releaseBooking();
    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
    expect(listBookings(book)).toHaveLength(1);
  });

  it("says the open times could not be loaded, and lists them on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () => networkFailure(),
        () => [proposeAt(clinic, FIRST_TIME)],
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    const error = await screen.findByTestId("booking-open-times-error");
    await user.click(within(error).getByRole("button", { name: "Try again" }));
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(await screen.findByTestId("booking-review")).toBeInTheDocument();
  });

  it("says when no time is open in the next two weeks", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      openTimeAnswers: [() => []],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);

    expect(
      await screen.findByTestId("booking-no-open-times"),
    ).toHaveTextContent("No open times in the next two weeks.");
  });

  it("asks Medplum for every open time from now over the next two weeks, and names the patient's time zone", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { find } = answerScheduling(medplum, await createClinic(medplum));

    const requestedAt = Date.now();
    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await waitFor(() =>
      expect(getTimeField()).toHaveAccessibleName("Time (Central Time)"),
    );

    const [findAddress] = listFindAddresses(find);
    const start = Date.parse(
      findAddress.searchParams.get(FIND_PARAMETER.START) ?? "",
    );
    const end = Date.parse(
      findAddress.searchParams.get(FIND_PARAMETER.END) ?? "",
    );
    expect(start).toBeGreaterThanOrEqual(requestedAt - 1000);
    expect(start).toBeLessThanOrEqual(Date.now());
    expect(end - start).toBe(14 * DAY_IN_MILLISECONDS);
    expect(findAddress.searchParams.get(FIND_PARAMETER.COUNT)).toBe("1000");
  });

  it("names a clinic from the clinic record Medplum includes when a kind of visit points to it with no name", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const oak = await medplum.readReference<Organization>({
      reference: clinic.services[0].providedBy?.reference,
    });
    const search = interceptSearches(medplum, async (search, resourceType) => {
      if (resourceType !== RESOURCE_TYPE.HEALTHCARE_SERVICE) {
        return search();
      }
      return {
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.SEARCHSET,
        entry: [
          ...clinic.services.map((service) => ({
            resource: {
              ...service,
              providedBy: { reference: service.providedBy?.reference },
            },
          })),
          { resource: oak },
        ],
      };
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    expect(await screen.findByTestId("booking-clinician")).toHaveTextContent(
      "Dr. Mira SyntheticOak Synthetic Dermatology",
    );
    const [, serviceQuery] =
      search.mock.calls.find(
        ([resourceType]) => resourceType === RESOURCE_TYPE.HEALTHCARE_SERVICE,
      ) ?? [];
    expect(
      readSearchRequest(medplum, RESOURCE_TYPE.HEALTHCARE_SERVICE, serviceQuery)
        .include,
    ).toEqual([
      {
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        searchParam: SEARCH_PARAMETER.ORGANIZATION,
        targetType: RESOURCE_TYPE.ORGANIZATION,
      },
    ]);
  });

  it("says a booking failed when Medplum's answer holds no visit", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      bookingAnswer: "empty",
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toBeInTheDocument();
    expect(screen.queryByTestId("booking-booked")).not.toBeInTheDocument();
  });

  it("says a booking failed, not that the time was taken, when the open times cannot be loaded again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => networkFailure(),
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toBeInTheDocument();
    expect(screen.getByTestId("booking-review")).toBeInTheDocument();
    expect(screen.queryByTestId("booking-time-error")).not.toBeInTheDocument();
  });

  it("shows the visit as booked when Medplum booked it but its answer never arrived, so the patient does not book twice", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book, bookedAppointments } = answerScheduling(medplum, clinic, {
      bookingAnswer: "lost",
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });
    const search = interceptSearches(medplum, async (search, resourceType) =>
      resourceType === RESOURCE_TYPE.APPOINTMENT
        ? {
            resourceType: RESOURCE_TYPE.BUNDLE,
            type: BUNDLE_TYPE.SEARCHSET,
            entry: bookedAppointments.map((resource) => ({ resource })),
          }
        : search(),
    );

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(screen.queryByTestId("booking-time-error")).not.toBeInTheDocument();
    expect(listBookings(book)).toHaveLength(1);
    const bookedSearches = search.mock.calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
      .map(
        ([, query]) =>
          readSearchRequest(medplum, RESOURCE_TYPE.APPOINTMENT, query).filters,
      );
    expect(bookedSearches).toContainEqual([
      {
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.EQUALS,
        value: FIRST_TIME,
      },
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: getReferenceString(HomerSimpson),
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: APPOINTMENT_STATUS.BOOKED,
      },
    ]);
  });

  it("forgets the time chosen when the patient chooses another kind of visit", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await chooseFirstTime(user);
    await chooseAnotherVisit(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(screen.getByTestId("booking-time-error")).toHaveTextContent(
      "Choose a time",
    );
    expect(screen.queryByTestId("booking-review")).not.toBeInTheDocument();
  });

  it("offers none of the times of the kind of visit chosen before while the next kind's times load", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        holdForever,
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await chooseFirstTime(user);
    await chooseAnotherVisit(user);
    await user.click(screen.getByTestId("booking-time"));

    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("hides the open times error while it loads them again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      openTimeAnswers: [() => networkFailure(), holdForever],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    const error = await screen.findByTestId("booking-open-times-error");
    await user.click(within(error).getByRole("button", { name: "Try again" }));

    expect(
      screen.queryByTestId("booking-open-times-error"),
    ).not.toBeInTheDocument();
  });

  it("moves focus back to the time each time Continue is pressed with no time chosen", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await user.click(screen.getByTestId("booking-continue"));
    await user.click(screen.getByTestId("booking-continue"));

    expect(getTimeField()).toHaveFocus();
  });

  it("moves focus to the title of each step, so a screen reader reads where the patient is", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    expect(screen.getByTestId("booking-title")).toHaveFocus();
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));
    await waitFor(() =>
      expect(screen.getByTestId("booking-title")).toHaveFocus(),
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Review your booking",
    );
    await user.click(screen.getByTestId("booking-back"));

    await waitFor(() =>
      expect(screen.getByTestId("booking-title")).toHaveFocus(),
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
  });

  it("asks for the open times of the kind of visit chosen", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { find } = answerScheduling(medplum, clinic);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    expect(
      within(screen.getByTestId("booking-visit")).getByRole("combobox"),
    ).toHaveAccessibleName("Selected Skin concern. Kind of visit");
    await user.click(screen.getByTestId("booking-visit"));
    await user.keyboard("{ArrowDown}{Enter}");

    await waitFor(() =>
      expect(
        find.mock.calls
          .filter(([url]) => String(url).includes(SCHEDULING_OPERATION.FIND))
          .map(([url]) =>
            new URL(String(url)).searchParams.get(
              FIND_PARAMETER.SERVICE_TYPE_REFERENCE,
            ),
          ),
      ).toEqual(clinic.services.map((service) => getReferenceString(service))),
    );
  });
});
