import { createReference, formatSearchQuery, type WithId } from "@medplum/core";
import type {
  Bundle,
  CareTeam,
  Patient,
  Practitioner,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  act,
  cleanup,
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
import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  CARE_PLAN_STATUS,
  CARE_TEAM_STATUS,
  HUMAN_NAME_USE,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import routes, {
  ALL_HEALTH_RECORDS_TAB,
  CARE_PLANS_TAB,
} from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { KEY_CODE } from "../../test-key-code";
import {
  assertValidResource,
  createAllergyIntolerance,
  createAppointment,
  createCarePlan,
  createDiagnosticReport,
  createMedicationRequest,
  DAY_IN_MILLISECONDS,
  interceptSearches,
  networkFailure,
  readSearchRequest,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import { searchRecords } from "../../test-record-filter";

type User = ReturnType<typeof userEvent.setup>;

const PATIENT_OPTION_TEST_IDENTIFIER = /^patient-option-/;

const ALL_MEDICATIONS = "all-medications";

const PAST_MEDICATIONS = "past-medications";

const accountPatient = HomerSimpson as WithId<Patient>;

const createPatient = (
  identifier: string,
  name: Patient["name"],
): WithId<Patient> => ({
  resourceType: RESOURCE_TYPE.PATIENT,
  id: identifier,
  name,
});

const theo = createPatient("synthetic-theo", [
  { given: ["Theo"], family: "Synthetic" },
]);

const ada = createPatient("synthetic-ada", [
  { use: HUMAN_NAME_USE.MAIDEN, given: ["Ada"], family: "Hart" },
  { use: HUMAN_NAME_USE.OFFICIAL, given: ["Ada"], family: "Synthetic" },
]);

const unnamedPatient = createPatient("synthetic-unnamed", undefined);

const patientWithEmptyName = createPatient("synthetic-empty-name", [
  { use: HUMAN_NAME_USE.OFFICIAL },
]);

const renderRoutes = (medplum: MockClient) => {
  const router = createMemoryRouter(routeObjects, {
    initialEntries: [routes.HOME],
  });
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

const answerPatientPage = (
  medplum: MockClient,
  query: Parameters<MockClient["search"]>[1],
  patients: WithId<Patient>[],
  pageSize: number,
): Bundle => {
  const searchRequest = readSearchRequest(
    medplum,
    RESOURCE_TYPE.PATIENT,
    query,
  );
  const offset = searchRequest.offset ?? 0;
  const nextOffset = offset + pageSize;
  const nextPage = medplum.fhirSearchUrl(
    RESOURCE_TYPE.PATIENT,
    formatSearchQuery({ ...searchRequest, offset: nextOffset }),
  );
  return {
    resourceType: RESOURCE_TYPE.BUNDLE,
    type: BUNDLE_TYPE.SEARCHSET,
    entry: patients.slice(offset, nextOffset).map((resource) => ({ resource })),
    link:
      nextOffset < patients.length
        ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: nextPage.toString() }]
        : [],
  };
};

const answerPatientSearches = (
  medplum: MockClient,
  patients: WithId<Patient>[],
  {
    failingSearchCount = 0,
    pageSize = patients.length,
  }: { failingSearchCount?: number; pageSize?: number } = {},
) => {
  let patientSearchCount = 0;
  return interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType !== RESOURCE_TYPE.PATIENT) {
      return search();
    }
    patientSearchCount += 1;
    if (patientSearchCount <= failingSearchCount) {
      throw networkFailure();
    }
    return answerPatientPage(medplum, query, patients, pageSize);
  });
};

const countPatientSearches = (search: ReturnType<typeof interceptSearches>) =>
  search.mock.calls.filter(
    ([resourceType]) => resourceType === RESOURCE_TYPE.PATIENT,
  ).length;

const listPatientSearchRequests = (
  medplum: MockClient,
  search: ReturnType<typeof interceptSearches>,
) =>
  search.mock.calls
    .filter(([resourceType]) => resourceType === RESOURCE_TYPE.PATIENT)
    .map(([, query]) =>
      readSearchRequest(medplum, RESOURCE_TYPE.PATIENT, query),
    );

const holdSearchesAbout = (
  medplum: MockClient,
  patients: WithId<Patient>[],
  heldPatient: WithId<Patient>,
) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType === RESOURCE_TYPE.PATIENT) {
      return answerPatientPage(medplum, query, patients, patients.length);
    }
    if (String(query).includes(heldPatient.id)) {
      await released;
    }
    return search();
  });
  return release;
};

const createCareTeam = (medplum: MockClient, patient: Patient) =>
  medplum.createResource<CareTeam>(
    assertValidResource({
      resourceType: RESOURCE_TYPE.CARE_TEAM,
      status: CARE_TEAM_STATUS.ACTIVE,
      subject: createReference(patient),
      participant: [
        {
          member: {
            ...createReference<Practitioner>({
              resourceType: RESOURCE_TYPE.PRACTITIONER,
              id: "synthetic-doctor",
            }),
            display: "Dr. Mira Synthetic",
          },
          role: [{ text: "Primary care physician" }],
        },
      ],
    }),
  );

const getSwitcher = () => screen.getByTestId("patient-switcher");

const listOptionNames = async (user: User) => {
  await user.click(getSwitcher());
  const optionNames = (
    await screen.findAllByTestId(PATIENT_OPTION_TEST_IDENTIFIER)
  ).map(({ textContent }) => textContent);
  await user.keyboard("{Escape}");
  return optionNames;
};

const choosePatient = async (user: User, patientName: string) => {
  await user.click(getSwitcher());
  const option = (
    await screen.findAllByTestId(PATIENT_OPTION_TEST_IDENTIFIER)
  ).find(({ textContent }) => textContent === patientName);
  if (!option) {
    throw new Error(`The switcher has no option named ${patientName}`);
  }
  await user.click(option);
};

const chooseNextPatientByKeyboard = (steps: number) => {
  const switcher = getSwitcher();
  switcher.focus();
  for (let step = 0; step < steps; step += 1) {
    fireEvent.keyDown(switcher, {
      key: "ArrowDown",
      keyCode: KEY_CODE.ARROW_DOWN,
    });
  }
  fireEvent.keyDown(switcher, { key: "Enter", keyCode: KEY_CODE.ENTER });
};

const createRecordsOnEveryPage = async (
  medplum: MockClient,
  patient: Patient,
  name: string,
) => {
  const patientReference = createReference(patient);
  await createAllergyIntolerance(
    medplum,
    { text: `${name} allergy` },
    "2026-03-12",
    { patient: patientReference },
  );
  await createMedicationRequest(medplum, `${name} medication`, "2026-04-02", {
    subject: patientReference,
  });
  await createDiagnosticReport(medplum, `${name} test`, "2026-05-14", [], {
    subject: patientReference,
  });
  await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, {
    title: `${name} plan`,
    subject: patientReference,
  });
  await createAppointment(
    medplum,
    APPOINTMENT_STATUS.BOOKED,
    new Date(Date.now() + DAY_IN_MILLISECONDS),
    {
      description: `${name} visit`,
      participant: [
        {
          actor: patientReference,
          status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
        },
      ],
    },
  );
};

const OWN_RECORDS = [
  "Homer Simpson",
  "Homer allergy",
  "Homer medication",
  "Homer test",
  "Homer plan",
  "Homer visit",
];

const PAGES = [
  {
    path: routes.HOME,
    pageTestIdentifier: "home",
    recordOwnerTestIdentifier: "home-record-owner",
    recordKind: "plan",
  },
  {
    path: routes.HEALTH_PROFILE,
    pageTestIdentifier: "about-you",
    recordOwnerTestIdentifier: "health-profile-record-owner",
    recordKind: "",
  },
  {
    path: routes.MEDICATIONS,
    pageTestIdentifier: "medications",
    recordOwnerTestIdentifier: "medications-record-owner",
    recordKind: "medication",
  },
  {
    path: routes.TEST_RESULTS,
    pageTestIdentifier: "test-results",
    recordOwnerTestIdentifier: "test-results-record-owner",
    recordKind: "test",
  },
  {
    path: routes.HEALTH_RECORDS,
    pageTestIdentifier: "health-records",
    recordOwnerTestIdentifier: "health-records-record-owner",
    recordKind: "allergy",
  },
  {
    path: routes.APPOINTMENTS,
    pageTestIdentifier: "appointments",
    recordOwnerTestIdentifier: "appointments-record-owner",
    recordKind: "visit",
  },
  {
    path: routes.CARE_PLANS,
    pageTestIdentifier: "care-plans",
    recordOwnerTestIdentifier: "care-plans-record-owner",
    recordKind: "plan",
  },
] as const;

describe("PatientSwitcher", () => {
  it("shows the account's own record as the only choice to an account that opens no other record", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = answerPatientSearches(medplum, [accountPatient]);

    renderRoutes(medplum);

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );
    await waitFor(() => expect(countPatientSearches(search)).toBe(1));
    expect(listPatientSearchRequests(medplum, search)[0].count).toBe(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(await screen.findByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    expect(await listOptionNames(user)).toEqual(["Homer Simpson · My record"]);
    expect(
      screen.queryByTestId("patient-switcher-error"),
    ).not.toBeInTheDocument();
  });

  it("shows the account's own record as loading from the start, so the header keeps its size, until the list of records arrives", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    let releasePatientSearch = () => {};
    const patientSearchReleased = new Promise<void>((resolve) => {
      releasePatientSearch = resolve;
    });
    interceptSearches(medplum, async (search, resourceType, query) => {
      if (resourceType !== RESOURCE_TYPE.PATIENT) {
        return search();
      }
      await patientSearchReleased;
      return answerPatientPage(medplum, query, [accountPatient, theo], 2);
    });

    renderRoutes(medplum);

    expect(await screen.findByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    expect(screen.getByTestId("patient-switcher-loading")).toHaveTextContent(
      "Loading",
    );

    await act(async () => releasePatientSearch());

    await waitFor(() =>
      expect(
        screen.queryByTestId("patient-switcher-loading"),
      ).not.toBeInTheDocument(),
    );
    expect(await listOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Theo Synthetic · Record you manage",
    ]);
  });

  it("lists the account's own record first as My record, then each dependent by the name in use in alphabetical order", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [theo, accountPatient, ada]);

    renderRoutes(medplum);

    expect(await screen.findByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    expect(await listOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Ada Synthetic · Record you manage",
      "Theo Synthetic · Record you manage",
    ]);
  });

  it.each([
    ["no name", unnamedPatient],
    ["a name with no parts", patientWithEmptyName],
  ])(
    "lists a dependent with %s as an unnamed patient",
    async (_, dependent) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerPatientSearches(medplum, [accountPatient, dependent]);

      renderRoutes(medplum);

      await screen.findByTestId("patient-switcher");
      expect(await listOptionNames(user)).toEqual([
        "Homer Simpson · My record",
        "Unnamed patient · Record you manage",
      ]);
      await choosePatient(user, "Unnamed patient · Record you manage");
      expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
        /^Record you manage$/,
      );
    },
  );

  it("labels the account's own record My record when the account has no name", async () => {
    const user = userEvent.setup();
    const namelessAccount = { ...accountPatient, name: undefined };
    const medplum = new MockClient({ profile: namelessAccount });
    answerPatientSearches(medplum, [namelessAccount, theo]);

    renderRoutes(medplum);

    await screen.findByTestId("patient-switcher");
    expect(await listOptionNames(user)).toEqual([
      "My record",
      "Theo Synthetic · Record you manage",
    ]);
  });

  it("lists the dependents from every page of the answer", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = answerPatientSearches(medplum, [accountPatient, theo, ada], {
      pageSize: 1,
    });

    renderRoutes(medplum);

    await screen.findByTestId("patient-switcher");
    expect(await listOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Ada Synthetic · Record you manage",
      "Theo Synthetic · Record you manage",
    ]);
    expect(countPatientSearches(search)).toBe(3);
  });

  it("lists a patient once though the answer brings it on two pages", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo, theo, ada], {
      pageSize: 2,
    });

    renderRoutes(medplum);

    await screen.findByTestId("patient-switcher");
    expect(await listOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Ada Synthetic · Record you manage",
      "Theo Synthetic · Record you manage",
    ]);
  });

  it("lists the account's own record first though the answer leaves it out", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [theo, ada]);
    renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");

    expect(await listOptionNames(user)).toEqual([
      "Homer Simpson · My record",
      "Ada Synthetic · Record you manage",
      "Theo Synthetic · Record you manage",
    ]);
    await choosePatient(user, "Theo Synthetic · Record you manage");
    await choosePatient(user, "Homer Simpson · My record");

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );
  });

  it("shows the dependent's records on every page once the account chooses them, and none of the account's own", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordsOnEveryPage(medplum, accountPatient, "Homer");
    await createRecordsOnEveryPage(medplum, theo, "Theo");
    await createMedicationRequest(medplum, "Theo inhaler", "2026-06-20", {
      subject: createReference(theo),
    });
    answerPatientSearches(medplum, [accountPatient, theo]);
    const router = renderRoutes(medplum);

    await waitFor(() =>
      expect(screen.getByTestId("home")).toHaveTextContent("Homer plan"),
    );
    await choosePatient(user, "Theo Synthetic · Record you manage");

    for (const {
      path,
      pageTestIdentifier,
      recordKind,
      recordOwnerTestIdentifier,
    } of PAGES) {
      await act(() => router.navigate(path));

      expect(
        await screen.findByTestId(recordOwnerTestIdentifier),
      ).toHaveTextContent(/^Record you manage · Theo Synthetic$/);
      const page = screen.getByTestId(pageTestIdentifier);
      if (recordKind) {
        await waitFor(() =>
          expect(page).toHaveTextContent(`Theo ${recordKind}`),
        );
      }
      for (const ownRecord of OWN_RECORDS) {
        expect(page).not.toHaveTextContent(ownRecord);
      }
      expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
        "Selected Theo Synthetic · Record you manage. Patient record",
      );
      expect(screen.getByTestId("account-name")).toHaveTextContent(
        /^Homer Simpson$/,
      );
    }

    await act(() => router.navigate(routes.HOME));
    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      /^Hello, Homer$/,
    );
    await act(() => router.navigate(routes.HEALTH_PROFILE));
    expect(await screen.findByTestId("about-you-heading")).toHaveTextContent(
      /^About the patient$/,
    );
    expect(screen.getByTestId("about-you")).toHaveTextContent(
      "PatientTheo SyntheticRecord accessA record you manage",
    );
    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("2 active prescriptions");
  });

  it("words each page for the dependent once the account chooses them, and for the account on its own record", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCareTeam(medplum, accountPatient);
    await createCareTeam(medplum, theo);
    answerPatientSearches(medplum, [accountPatient, theo]);
    const router = renderRoutes(medplum);
    const careTeamKey = CARE_PLANS_TAB.CARE_TEAM.key;
    await act(() => router.navigate(routes.CARE_PLANS));
    await user.click(await screen.findByTestId(`${careTeamKey}-tab`));
    expect(
      await screen.findByTestId(`${careTeamKey}-record-basis`),
    ).toHaveTextContent(/^Based on your available clinical records$/);

    await choosePatient(user, "Theo Synthetic · Record you manage");

    expect(
      await screen.findByTestId("care-plans-description"),
    ).toHaveTextContent(
      /^What their care teams recorded, the next steps, and the status of earlier care\.$/,
    );
    await user.click(screen.getByTestId(`${careTeamKey}-tab`));
    expect(
      await screen.findByTestId(`${careTeamKey}-record-basis`),
    ).toHaveTextContent(/^Based on their available clinical records$/);
    await act(() => router.navigate(routes.HOME));
    expect(
      await screen.findByTestId("health-profile-section-title"),
    ).toHaveTextContent(/^Health profile$/);
    await act(() => router.navigate(routes.HEALTH_PROFILE));
    expect(
      await screen.findByTestId("health-profile-description"),
    ).toHaveTextContent(
      /^A summary for understanding their health\. Open each section to see individual records\.$/,
    );
    await act(() => router.navigate(routes.HEALTH_RECORDS));
    expect(
      await screen.findByTestId("health-records-description"),
    ).toHaveTextContent(/^Browse their available history by type\.$/);
    await act(() => router.navigate(routes.MEDICATIONS));
    for (const tabKey of [ALL_MEDICATIONS, PAST_MEDICATIONS]) {
      await user.click(screen.getByTestId(`${tabKey}-tab`));
      expect(await screen.findByTestId(`${tabKey}-empty`)).toHaveTextContent(
        "A missing medicine record does not confirm that they take no medicines.",
      );
    }
  });

  it("says whose history a search that finds nothing does not rule out", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);
    const router = renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");
    await act(() => router.navigate(routes.HEALTH_RECORDS));
    const findNoMatchNotice = async () => {
      await searchRecords(user, "Nothing on this record");
      return screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-no-match`);
    };

    expect(await findNoMatchNotice()).toHaveTextContent(
      "This does not establish that you have no relevant history.",
    );

    await choosePatient(user, "Theo Synthetic · Record you manage");

    expect(await findNoMatchNotice()).toHaveTextContent(
      "This does not establish that they have no relevant history.",
    );
  });

  it("lists the other names on the chosen record, worded for whose record it is", async () => {
    const user = userEvent.setup();
    const accountWithMaidenName = {
      ...accountPatient,
      name: [
        ...(accountPatient.name ?? []),
        { use: HUMAN_NAME_USE.MAIDEN, given: ["Homer"], family: "Jay" },
      ],
    };
    const medplum = new MockClient({ profile: accountWithMaidenName });
    answerPatientSearches(medplum, [accountWithMaidenName, ada]);
    const router = renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");
    await act(() => router.navigate(routes.HEALTH_PROFILE));

    const openOtherNames = async () => {
      await user.click(await screen.findByTestId("other-names-toggle"));
      return screen.findByTestId("other-names");
    };
    const listOtherNames = (otherNames: HTMLElement) =>
      within(otherNames)
        .getAllByTestId("other-name")
        .map(({ textContent }) => textContent);

    const ownOtherNames = await openOtherNames();
    expect(screen.getByTestId("other-names-toggle")).toHaveTextContent(
      "Other names on your record",
    );
    expect(ownOtherNames).toHaveTextContent(
      "Some of your clinics recorded you under these names.",
    );
    expect(listOtherNames(ownOtherNames)).toEqual(["Homer Jay · Maiden name"]);

    await choosePatient(user, "Ada Synthetic · Record you manage");

    const dependentOtherNames = await openOtherNames();
    expect(screen.getByTestId("other-names-toggle")).toHaveTextContent(
      "Other names on their record",
    );
    expect(dependentOtherNames).toHaveTextContent(
      "Some of their clinics recorded them under these names.",
    );
    expect(listOtherNames(dependentOtherNames)).toEqual([
      "Ada Hart · Maiden name",
    ]);
  });

  it("opens the account's own record again when the page is reloaded", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);
    renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");
    await choosePatient(user, "Theo Synthetic · Record you manage");
    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );

    cleanup();
    renderRoutes(medplum);

    expect(await screen.findByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );
  });

  it("shows the account's own records again when the account chooses My record", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordsOnEveryPage(medplum, accountPatient, "Homer");
    await createRecordsOnEveryPage(medplum, theo, "Theo");
    answerPatientSearches(medplum, [accountPatient, theo]);
    const router = renderRoutes(medplum);
    await act(() => router.navigate(routes.MEDICATIONS));
    await screen.findByTestId("patient-switcher");

    await choosePatient(user, "Theo Synthetic · Record you manage");
    await waitFor(() =>
      expect(screen.getByTestId("medications")).toHaveTextContent(
        "Theo medication",
      ),
    );
    await choosePatient(user, "Homer Simpson · My record");

    expect(
      await screen.findByTestId("medications-record-owner"),
    ).toHaveTextContent(/^Your record · Homer Simpson$/);
    await waitFor(() =>
      expect(screen.getByTestId("medications")).toHaveTextContent(
        "Homer medication",
      ),
    );
    expect(screen.getByTestId("medications")).not.toHaveTextContent("Theo");
    await act(() => router.navigate(routes.HEALTH_PROFILE));
    expect(await screen.findByTestId("about-you-heading")).toHaveTextContent(
      /^About you$/,
    );
    expect(screen.getByTestId("about-you")).toHaveTextContent(
      "PatientHomer SimpsonRecord accessYour own record",
    );
  });

  it.each([
    {
      path: routes.MEDICATIONS,
      pageTestIdentifier: "medications",
      recordOwnerTestIdentifier: "medications-record-owner",
      ownRecord: "Homer medication",
      dependentRecord: "Theo medication",
    },
    {
      path: routes.HOME,
      pageTestIdentifier: "home",
      recordOwnerTestIdentifier: "home-record-owner",
      ownRecord: "Homer plan",
      dependentRecord: "Theo plan",
    },
  ])(
    "never shows the account's own records on $pageTestIdentifier under the dependent's name while the dependent's records load",
    async ({
      dependentRecord,
      ownRecord,
      pageTestIdentifier,
      path,
      recordOwnerTestIdentifier,
    }) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordsOnEveryPage(medplum, accountPatient, "Homer");
      await createRecordsOnEveryPage(medplum, theo, "Theo");
      const releaseTheo = holdSearchesAbout(
        medplum,
        [accountPatient, theo],
        theo,
      );
      const router = renderRoutes(medplum);
      await act(() => router.navigate(path));
      await waitFor(() =>
        expect(screen.getByTestId(pageTestIdentifier)).toHaveTextContent(
          ownRecord,
        ),
      );

      await choosePatient(user, "Theo Synthetic · Record you manage");

      expect(
        await screen.findByTestId(recordOwnerTestIdentifier),
      ).toHaveTextContent(/^Record you manage · Theo Synthetic$/);
      const page = screen.getByTestId(pageTestIdentifier);
      expect(page).not.toHaveTextContent(ownRecord);
      expect(page).not.toHaveTextContent(dependentRecord);
      await act(async () => releaseTheo());
      await waitFor(() =>
        expect(screen.getByTestId(pageTestIdentifier)).toHaveTextContent(
          dependentRecord,
        ),
      );
    },
  );

  it("lets the account choose a dependent with the keyboard", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);

    renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");
    chooseNextPatientByKeyboard(2);

    await waitFor(() =>
      expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
        /^Record you manage · Theo Synthetic$/,
      ),
    );
  });

  it("offers the switcher to screen readers as a combobox named for the patient record shown", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);
    renderRoutes(medplum);
    const switcher = await screen.findByTestId("patient-switcher");

    await choosePatient(user, "Theo Synthetic · Record you manage");

    expect(switcher).toHaveAttribute("role", "combobox");
    expect(switcher).toHaveAccessibleName(
      "Selected Theo Synthetic · Record you manage. Patient record",
    );
  });

  it("keeps the chosen record while the account moves between pages", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);
    const router = renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");

    await choosePatient(user, "Theo Synthetic · Record you manage");
    await act(() => router.navigate(routes.APPOINTMENTS));
    await act(() => router.navigate(-1));

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );
    expect(router.state.location.search).toBe("");
  });

  it("opens the account's own record again after the account signs out and back in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [accountPatient, theo]);
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });
    renderRoutes(medplum);
    await screen.findByTestId("patient-switcher");
    await choosePatient(user, "Theo Synthetic · Record you manage");
    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Record you manage · Theo Synthetic$/,
    );

    await user.click(screen.getByTestId("sign-out"));
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    await user.type(await screen.findByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "password");
    await user.click(screen.getByTestId("sign-in"));

    expect(await screen.findByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );
  });

  it("tells the account when the records it can open cannot be listed, keeps its own record on screen, and lists them when it tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = answerPatientSearches(medplum, [accountPatient, theo], {
      failingSearchCount: 1,
    });

    renderRoutes(medplum);

    const error = await screen.findByTestId("patient-switcher-error");
    expect(error).toHaveAttribute("role", "alert");
    expect(error).toHaveTextContent("Could not load the records you can open.");
    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Homer Simpson$/,
    );

    await user.click(within(error).getByTestId("patient-switcher-retry"));

    expect(await screen.findByTestId("patient-switcher")).toHaveAccessibleName(
      "Selected Homer Simpson · My record. Patient record",
    );
    expect(
      screen.queryByTestId("patient-switcher-error"),
    ).not.toBeInTheDocument();
    expect(countPatientSearches(search)).toBe(2);
  });

  it("tells the account again when trying again fails too", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = answerPatientSearches(medplum, [accountPatient, theo], {
      failingSearchCount: 2,
    });
    renderRoutes(medplum);

    await user.click(await screen.findByTestId("patient-switcher-retry"));

    await waitFor(() => expect(countPatientSearches(search)).toBe(2));
    expect(
      await screen.findByTestId("patient-switcher-error"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("patient-switcher")).not.toBeInTheDocument();
  });

  it("tells the account when a later page of the records it can open fails", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    let patientSearchCount = 0;
    interceptSearches(medplum, async (search, resourceType, query) => {
      if (resourceType !== RESOURCE_TYPE.PATIENT) {
        return search();
      }
      patientSearchCount += 1;
      if (patientSearchCount === 2) {
        throw networkFailure();
      }
      return answerPatientPage(medplum, query, [accountPatient, theo, ada], 1);
    });

    renderRoutes(medplum);

    expect(
      await screen.findByTestId("patient-switcher-error"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("patient-switcher")).not.toBeInTheDocument();
  });
});
