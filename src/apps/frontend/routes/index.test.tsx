import {
  ClientStorage,
  encodeBase64Url,
  MemoryStorage,
  ReadablePromise,
  unauthorized,
  type LoginState,
} from "@medplum/core";
import type { Bundle, Dosage, Patient } from "@medplum/fhirtypes";
import { DrAliceSmith, HomerSimpson, MockClient } from "@medplum/mock";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LightTheme } from "baseui";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { ApplicationErrorBoundary } from "../components";
import constant from "../constants";
import routes, { ALL_HEALTH_RECORDS_TAB } from "../constants/routes";
import {
  APPOINTMENT_STATUS,
  CARE_PLAN_STATUS,
  HUMAN_NAME_USE,
  RESOURCE_TYPE,
} from "../constants/fhir";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import {
  addListedOrganizations,
  createAllergyIntolerance,
  createAppointment,
  createCarePlan,
  createMedicationRequest,
  createRecordSources,
  DAY_IN_MILLISECONDS,
  interceptBatches,
  interceptSearches,
  networkFailure,
  newPatient,
  oakDermatology,
} from "../test-medplum";
import { TestProviders } from "../test-providers";
import { silenceExpectedRenderError } from "../test-render-error";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

const renderRoutes = (medplum: MockClient, path: InitialEntry = "/") => {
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

const createMedplumAccessToken = (secondsUntilExpiry: number) =>
  [
    { alg: "none" },
    {
      login_id: "synthetic-login",
      exp: Math.floor(Date.now() / 1000) + secondsUntilExpiry,
    },
  ]
    .map((part) => encodeBase64Url(JSON.stringify(part)))
    .concat("synthetic-signature")
    .join(".");

const createStoredSession = (accessToken: string) => {
  const storage = new ClientStorage(new MemoryStorage());
  const login: LoginState = {
    accessToken,
    refreshToken: "",
    project: { reference: "Project/synthetic-project" },
    profile: { reference: "Patient/synthetic-patient" },
  };
  storage.setObject("activeLogin", login);
  return storage;
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const signIn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(await screen.findByTestId("email"), "patient@example.com");
  await user.type(screen.getByTestId("password"), "password");
  await user.click(screen.getByTestId("sign-in"));
};

const mockSignUp = (medplum: MockClient) => {
  vi.spyOn(medplum, "startNewUser").mockResolvedValue({
    login: "synthetic-login",
  });
  vi.spyOn(medplum, "startNewPatient").mockResolvedValue({
    login: "synthetic-login",
    code: "synthetic-code",
  });
  vi.spyOn(medplum, "processCode").mockImplementation(async () => {
    medplum.mock.setProfile(newPatient);
    return newPatient;
  });
};

const signUp = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(await screen.findByTestId("first-name"), "Riley");
  await user.type(screen.getByTestId("last-name"), "Synthetic");
  await user.type(screen.getByTestId("email"), "riley@example.com");
  await user.type(screen.getByTestId("password"), "synthetic-password-91");
  await user.click(screen.getByTestId("continue"));
};

const getNavigationLink = (container: HTMLElement, path: string) => {
  const [link] = within(within(container).getByTestId("sidebar-navigation"))
    .getAllByTestId("navigation-link")
    .filter((element) => element.getAttribute("href") === path);
  expect(link).toBeDefined();
  return link;
};

const expectAccountAtFoot = (container: HTMLElement) => {
  const navigation = within(container).getByTestId("sidebar-navigation");
  const sidebarContent = within(container).getByTestId("sidebar-content");
  const accountSpace = within(container).getByTestId("sidebar-account-space");
  const accountSummary = within(container).getByTestId("account-summary");
  expect(accountSummary).toContainElement(
    within(container).getByTestId("account-name"),
  );
  expect(accountSummary).toContainElement(
    within(container).getByTestId("sign-out"),
  );
  expect(accountSpace).toContainElement(accountSummary);
  expect(accountSpace).not.toContainElement(navigation);
  expect(sidebarContent).toContainElement(navigation);
  expect(sidebarContent).toContainElement(accountSpace);
  expect(
    navigation.compareDocumentPosition(accountSpace) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(getComputedStyle(accountSummary)).toMatchObject({
    position: "sticky",
    bottom: LightTheme.sizing.scale800,
  });
  expect(getComputedStyle(accountSummary).marginTop).not.toBe("auto");
  expect(getComputedStyle(accountSpace)).toMatchObject({
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-end",
    flexGrow: "1",
  });
  expect(getComputedStyle(sidebarContent)).toMatchObject({
    display: "flex",
    flexDirection: "column",
    minHeight: "100%",
  });
};

const openNavigationDrawer = async (
  user: ReturnType<typeof userEvent.setup>,
) => {
  await user.click(await screen.findByTestId("open-navigation"));
  return screen.findByTestId("navigation-drawer");
};

const recordWhetherNextClickIsLeftToTheBrowser = () => {
  const record = { isLeftToTheBrowser: false };
  document.addEventListener(
    "click",
    (event) => {
      record.isLeftToTheBrowser = !event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  return record;
};

const UNREADABLE_PRESCRIPTION_FAILURE = "toSorted is not a function";

const UNREADABLE_NAME_FAILURE = "Synthetic failure";

const createPrescriptionThatCannotBeDrawn = (medplum: MockClient) =>
  createMedicationRequest(medplum, "Synthetic amoxicillin", "2026-11-01", {
    dosageInstruction: {
      text: "Take one tablet by mouth",
    } as unknown as Dosage[],
  });

const correctPrescription = (
  medplum: MockClient,
  prescription: Awaited<ReturnType<typeof createPrescriptionThatCannotBeDrawn>>,
) =>
  medplum.updateResource({
    ...prescription,
    dosageInstruction: [{ text: "Take one tablet by mouth every 8 hours" }],
  });

const createPatientWithUnreadableName = () => {
  const reading = { isNameReadable: false };
  const patient = Object.defineProperty({ ...HomerSimpson }, "name", {
    get: () => {
      if (!reading.isNameReadable) {
        throw new Error(UNREADABLE_NAME_FAILURE);
      }
      return HomerSimpson.name;
    },
  });
  return { patient, reading };
};

const STORAGE_FAILURE = "Synthetic storage failure";

const UNREADABLE_PROFILE_FAILURE = "Synthetic profile failure";

const createClientWhoseStorageCannotStart = () =>
  new MockClient({
    profile: HomerSimpson,
    storage: Object.assign(new ClientStorage(new MemoryStorage()), {
      getInitPromise: () => Promise.reject(new Error(STORAGE_FAILURE)),
    }),
  });

const createClientWhoseProfileCannotBeRead = () => {
  const medplum = new MockClient({ profile: HomerSimpson });
  vi.spyOn(medplum, "getProfile").mockReturnValue(
    Object.defineProperty({ ...HomerSimpson }, "resourceType", {
      get: () => {
        throw new Error(UNREADABLE_PROFILE_FAILURE);
      },
    }),
  );
  return medplum;
};

const FAILURES_ABOVE_THE_PAGES = [
  [
    "the session cannot be restored",
    STORAGE_FAILURE,
    createClientWhoseStorageCannotStart,
  ],
  [
    "the portal fails above its pages",
    UNREADABLE_PROFILE_FAILURE,
    createClientWhoseProfileCannotBeRead,
  ],
] as const;

const HEALTH_PROFILE_SECTION_LINKS = [
  [
    "View profile",
    "health-profile-section-view-profile",
    routes.HEALTH_PROFILE,
    "health-profile",
  ],
  [
    "Browse records",
    "health-profile-section-browse-records",
    routes.HEALTH_RECORDS,
    "health-records",
  ],
] as const;

const watchPageReload = () => {
  const location = Object.getOwnPropertyDescriptor(window, "location");
  const reload = vi.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, reload },
  });
  onTestFinished(() => {
    if (location) {
      Object.defineProperty(window, "location", location);
    }
  });
  return reload;
};

const failPrescriptionSearchesWhileUnreachable = (medplum: MockClient) => {
  const prescriptions = { areReachable: false };
  interceptSearches(medplum, (search, resourceType) =>
    resourceType === RESOURCE_TYPE.MEDICATION_REQUEST &&
    !prescriptions.areReachable
      ? Promise.reject(networkFailure())
      : search(),
  );
  return prescriptions;
};

const holdFirstPrescriptionSearch = (medplum: MockClient) => {
  const heldSearch = {
    isHeld: false,
    release: (): Promise<unknown> => Promise.resolve(),
  };
  interceptSearches(medplum, (search, resourceType) => {
    if (
      resourceType !== RESOURCE_TYPE.MEDICATION_REQUEST ||
      heldSearch.isHeld
    ) {
      return search();
    }
    heldSearch.isHeld = true;
    const answer = search();
    return new Promise((resolve) => {
      heldSearch.release = () => {
        resolve(answer);
        return answer;
      };
    });
  });
  return heldSearch;
};

const listPrescriptionTitles = async () =>
  within(await screen.findByTestId("all-medications-list"))
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);

const createScreenWidth = () =>
  Object.assign(new EventTarget(), {
    matches: false,
    media: "",
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });

const watchForTestIdentifiers = async (
  testIdentifiers: string[],
  action: () => Promise<void>,
) => {
  const selector = testIdentifiers
    .map((testIdentifier) => `[data-testid="${testIdentifier}"]`)
    .join(", ");
  const holdsTestIdentifier = (node: Node) =>
    node instanceof Element &&
    (node.matches(selector) || node.querySelector(selector) !== null);
  const showsTestIdentifier = ({
    addedNodes,
    oldValue,
    removedNodes,
    target,
  }: MutationRecord) =>
    testIdentifiers.includes(oldValue ?? "") ||
    [target, ...addedNodes, ...removedNodes].some(holdsTestIdentifier);
  let hasTestIdentifierAppeared = false;
  const recordChanges = (changes: MutationRecord[]) => {
    hasTestIdentifierAppeared ||= changes.some(showsTestIdentifier);
  };
  const observer = new MutationObserver(recordChanges);
  observer.observe(document.body, {
    attributeFilter: ["data-testid"],
    attributeOldValue: true,
    childList: true,
    subtree: true,
  });
  try {
    await action();
  } finally {
    recordChanges(observer.takeRecords());
    observer.disconnect();
  }
  return hasTestIdentifierAppeared;
};

const HOME_FAILURE_TEST_IDENTIFIERS = [
  "home-overview-error",
  "active-care-plans-unavailable",
  "available-sources-unavailable",
  "next-visit-unavailable",
  "current-care-unavailable",
  "last-received-unavailable",
];

const HOME_REQUEST_COUNT_ON_ARRIVAL = 6;

const PATIENT_LIST_REQUEST_COUNT = 1;

const leaveHome = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(
    getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
  );
  await screen.findByTestId("medications");
};

const returnToHome = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(
    getNavigationLink(screen.getByTestId("sidebar"), routes.HOME),
  );
  await screen.findByTestId("active-care-plans");
  await screen.findByTestId("next-visit");
};

const tabUntilFocused = async (
  user: ReturnType<typeof userEvent.setup>,
  element: HTMLElement,
) => {
  for (let step = 0; step < 20 && document.activeElement !== element; step++) {
    await user.tab();
  }
  expect(element).toHaveFocus();
};

describe("ApplicationRoutes", () => {
  it("shows the first page to a visitor who opens the portal's address", async () => {
    const router = renderRoutes(new MockClient({ profile: null }));

    expect(await screen.findByTestId("landing")).toBeInTheDocument();
    expect(screen.queryByTestId("email")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("shows the sign-in page to a visitor who opens any other page", async () => {
    const router = renderRoutes(
      new MockClient({ profile: null }),
      routes.MEDICATIONS,
    );

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("shows the first page, not Home, when the stored session belongs to staff, not a patient", async () => {
    renderRoutes(new MockClient({ profile: DrAliceSmith }));

    expect(await screen.findByTestId("landing")).toBeInTheDocument();
    expect(screen.queryByTestId("home-greeting")).not.toBeInTheDocument();
  });

  it("shows the first page when the stored session has expired", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const medplum = new MockClient({
      profile: null,
      storage: createStoredSession(createMedplumAccessToken(-60)),
      fetch: async () => jsonResponse(401, unauthorized),
    });

    renderRoutes(medplum);

    expect(await screen.findByTestId("landing")).toBeInTheDocument();
    expect(screen.queryByTestId("session-loading")).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalled();
  });

  it("sends a signed-in patient who opens the sign-in page to Home", async () => {
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      "/sign-in",
    );

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });

  it("names the patient by their current name in every place the portal names them, never by a maiden name listed first", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({
      profile: {
        ...HomerSimpson,
        name: [
          { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
          {
            use: HUMAN_NAME_USE.OFFICIAL,
            given: ["Eleanor"],
            family: "Walsh",
          },
        ],
      },
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    const router = renderRoutes(medplum);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      /^Hello, Eleanor$/,
    );
    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      /^Your record · Eleanor Walsh$/,
    );
    expect(screen.getByTestId("account-name")).toHaveTextContent(
      /^Eleanor Walsh$/,
    );
    expect(document.body).not.toHaveTextContent("Hart");

    const pages = [
      [routes.HEALTH_PROFILE, "health-profile-record-owner"],
      [routes.MEDICATIONS, "medications-record-owner"],
      [routes.TEST_RESULTS, "test-results-record-owner"],
      [routes.HEALTH_RECORDS, "health-records-record-owner"],
      [routes.APPOINTMENTS, "appointments-record-owner"],
      [routes.CARE_PLANS, "care-plans-record-owner"],
    ] as const;
    for (const [path, recordOwnerTestIdentifier] of pages) {
      await act(() => router.navigate(path));

      expect(
        await screen.findByTestId(recordOwnerTestIdentifier),
      ).toHaveTextContent(/^Your record · Eleanor Walsh$/);
      expect(screen.getByTestId("account-name")).toHaveTextContent(
        /^Eleanor Walsh$/,
      );
      expect(document.body).not.toHaveTextContent("Hart");
    }

    await act(() => router.navigate(routes.HEALTH_PROFILE));
    expect(await screen.findByTestId("about-you")).toHaveTextContent(
      "PatientEleanor Walsh",
    );

    await act(() => router.navigate(`${routes.HEALTH_RECORDS}?tab=allergies`));
    await user.click(
      await screen.findByRole("button", { name: "View record: Penicillin" }),
    );
    const recordDetails = within(
      await screen.findByTestId("health-record-dialog"),
    ).getByTestId("health-record-details");
    expect(recordDetails).toHaveTextContent("PatientEleanor Walsh");
    expect(recordDetails).not.toHaveTextContent("Hart");
  });

  it("takes a patient from the sign-in page to Home without adding a history entry", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });

    const router = renderRoutes(medplum, routes.SIGN_IN);
    await signIn(user);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Homer",
    );
    expect(router.state.location.pathname).toBe("/");
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("takes a visitor from the sign-in page to create an account, and Back returns to sign-in", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: null }),
      routes.SIGN_IN,
    );

    await user.click(await screen.findByTestId("create-account-link"));

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "Create your account",
    );
    expect(screen.getByRole("main")).toContainElement(
      screen.getByTestId("first-name"),
    );
    expect(router.state.location.pathname).toBe(routes.SIGN_UP);

    await act(() => router.navigate(-1));

    expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("sends a signed-in patient who opens the page to create an account to Home", async () => {
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      routes.SIGN_UP,
    );

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("takes a new patient from creating an account to an empty Home without adding a history entry", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);

    const router = renderRoutes(medplum, routes.SIGN_UP);
    await signUp(user);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Riley",
    );
    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "No ongoing plans",
    );
    expect(await screen.findByTestId("available-sources")).toHaveTextContent(
      "No sources",
    );
    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      "None booked",
    );
    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("does not show the previous patient's record to a person who creates an account on the same device", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });

    renderRoutes(medplum);
    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    await user.click(screen.getByTestId("sign-out"));
    await user.click(await screen.findByTestId("landing-create-account"));

    mockSignUp(medplum);
    interceptSearches(medplum, (search, resourceType) =>
      resourceType === RESOURCE_TYPE.CARE_PLAN
        ? new ReadablePromise(new Promise(() => {}))
        : search(),
    );
    await signUp(user);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Riley",
    );
    expect(screen.queryByTestId("active-care-plans")).not.toBeInTheDocument();
    expect(screen.getByTestId("active-care-plans-loading")).toBeInTheDocument();
  });

  it("keeps the sign-in page on screen while Medplum loads the profile", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const processCode = vi
      .spyOn(medplum, "processCode")
      .mockImplementation(() => {
        vi.spyOn(medplum, "isLoading").mockReturnValue(true);
        medplum.dispatchEvent({ type: "profileRefreshing" });
        return new Promise(() => {});
      });

    renderRoutes(medplum, routes.SIGN_IN);
    await signIn(user);

    await waitFor(() => expect(processCode).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("sign-in")).toBeInTheDocument();
    expect(screen.queryByTestId("session-loading")).not.toBeInTheDocument();
  });

  it("shows the error and keeps no session when the profile cannot be loaded after the password is accepted", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({
      profile: null,
      fetch: async (url: string) => {
        if (url.endsWith("auth/login")) {
          return jsonResponse(200, {
            login: "synthetic-login",
            code: "synthetic-code",
          });
        }
        if (url.endsWith("oauth2/token")) {
          return jsonResponse(200, {
            access_token: createMedplumAccessToken(3600),
            token_type: "Bearer",
            project: { reference: "Project/synthetic-project" },
            profile: { reference: "Patient/synthetic-patient" },
          });
        }
        throw networkFailure();
      },
    });

    renderRoutes(medplum, routes.SIGN_IN);
    await signIn(user);

    expect(await screen.findByTestId("sign-in-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(screen.queryByTestId("session-loading")).not.toBeInTheDocument();
    expect(medplum.getActiveLogin()).toBeUndefined();
  });

  it("shows Home to a signed-in patient and returns to the first page after signing out on Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });

    const router = renderRoutes(medplum);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Homer",
    );
    expect(router.state.location.pathname).toBe("/");
    await user.click(screen.getByTestId("sign-out"));
    expect(await screen.findByTestId("landing")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("opens the first page at its top after signing out on Home, though Home was scrolled", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderRoutes(medplum);
    await screen.findByTestId("home-greeting");

    expect(scrollTo).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("sign-out"));

    expect(await screen.findByTestId("landing")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it("shows the sign-in page after signing out on any page other than Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });

    const router = renderRoutes(medplum, routes.MEDICATIONS);
    await user.click(await screen.findByTestId("sign-out"));

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("does not show the previous patient's record to the next patient who signs in on the same device", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });

    renderRoutes(medplum);
    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    await user.click(screen.getByTestId("sign-out"));
    await user.click(await screen.findByTestId("landing-sign-in"));
    expect(await screen.findByTestId("email")).toBeInTheDocument();

    const nextPatient: Patient = {
      resourceType: RESOURCE_TYPE.PATIENT,
      id: "synthetic-next-patient",
      name: [{ given: ["Riley"], family: "Synthetic" }],
    };
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(nextPatient);
      return nextPatient;
    });
    interceptSearches(medplum, (search, resourceType) =>
      resourceType === RESOURCE_TYPE.CARE_PLAN
        ? new ReadablePromise(new Promise(() => {}))
        : search(),
    );
    await signIn(user);

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Riley",
    );
    expect(screen.queryByTestId("active-care-plans")).not.toBeInTheDocument();
    expect(screen.getByTestId("active-care-plans-loading")).toBeInTheDocument();
  });

  it("ends the session on this device when the sign-out request fails", async () => {
    const user = userEvent.setup();
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const medplum = new MockClient({
      profile: HomerSimpson,
      storage: createStoredSession("synthetic-access-token"),
      fetch: async () => {
        throw networkFailure();
      },
    });

    renderRoutes(medplum);
    await user.click(await screen.findByTestId("sign-out"));

    await waitFor(() => expect(medplum.getActiveLogin()).toBeUndefined());
    expect(medplum.getAccessToken()).toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith(expect.any(TypeError));
  });

  it("greets a patient whose name has no given part without a trailing comma", async () => {
    renderRoutes(
      new MockClient({
        profile: {
          resourceType: RESOURCE_TYPE.PATIENT,
          id: "synthetic-patient",
          name: [{ family: "Simpson" }],
        },
      }),
    );

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      /^Hello$/,
    );
  });

  it("shows the signed-in patient's name in the sidebar", async () => {
    renderRoutes(new MockClient({ profile: HomerSimpson }));

    const sidebar = await screen.findByTestId("sidebar");
    expect(within(sidebar).getByTestId("account-name")).toHaveTextContent(
      "Homer Simpson",
    );
  });

  it.each([
    ["a short page, Care plans with no plans", routes.CARE_PLANS, "care-plans"],
    ["a long page, Home", routes.HOME, "home"],
  ])(
    "applies the rules that place the account and Sign out at the foot of the sidebar, after the links, and stick them to the bottom of the window, on %s",
    async (_, path, pageTestIdentifier) => {
      renderRoutes(new MockClient({ profile: HomerSimpson }), path);

      await screen.findByTestId(pageTestIdentifier);
      const sidebar = screen.getByTestId("sidebar");

      expectAccountAtFoot(sidebar);
    },
  );

  it.each([
    ["Health profile", routes.HEALTH_PROFILE, "health-profile"],
    ["Medications", routes.MEDICATIONS, "medications"],
    ["Test results", routes.TEST_RESULTS, "test-results"],
    ["Health records", routes.HEALTH_RECORDS, "health-records"],
    ["Appointments", routes.APPOINTMENTS, "appointments"],
    ["Care plans", routes.CARE_PLANS, "care-plans"],
  ])(
    "takes a patient to %s from the sidebar and marks it as the current page",
    async (_, path, pageTestIdentifier) => {
      const user = userEvent.setup();
      const router = renderRoutes(new MockClient({ profile: HomerSimpson }));

      const sidebar = await screen.findByTestId("sidebar");
      await user.click(getNavigationLink(sidebar, path));

      expect(await screen.findByTestId(pageTestIdentifier)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      expect(getNavigationLink(sidebar, path)).toHaveAttribute(
        "aria-current",
        "page",
      );
    },
  );

  it("lists the sections in the sidebar in the prototype's order", async () => {
    renderRoutes(new MockClient({ profile: HomerSimpson }));

    const sidebar = await screen.findByTestId("sidebar");
    expect(
      within(within(sidebar).getByTestId("sidebar-navigation"))
        .getAllByTestId("navigation-link")
        .map((link) => link.textContent),
    ).toEqual([
      "Home",
      "Health profile",
      "Appointments",
      "Medications",
      "Test results",
      "Health records",
      "Care plans",
      "People & access",
    ]);
  });

  it("takes a patient from Health profile to the Allergies tab of Health records, marked as the current page", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      routes.HEALTH_PROFILE,
    );

    await user.click(
      await screen.findByTestId("health-profile-active-allergies-link"),
    );

    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HEALTH_RECORDS);
    expect(router.state.location.search).toBe("?tab=allergies");
    expect(screen.getByTestId("allergies-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_RECORDS),
    ).toHaveAttribute("aria-current", "page");
  });

  it("takes a patient from Home's next visit to that visit on Appointments, marked as the current page, and Back returns to Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const nextVisit = await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date(Date.now() + 3 * DAY_IN_MILLISECONDS),
    );
    const router = renderRoutes(medplum);

    await user.click(await screen.findByTestId("next-visit-link"));

    expect(await screen.findByTestId("appointment-dialog")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.APPOINTMENTS);
    expect(router.state.location.search).toBe(
      `?tab=upcoming&visit=${nextVisit.id}`,
    );
    expect(
      getNavigationLink(screen.getByTestId("sidebar"), routes.APPOINTMENTS),
    ).toHaveAttribute("aria-current", "page");
    await act(() => router.navigate(-1));
    expect(await screen.findByTestId("home")).toBeInTheDocument();
  });

  it("takes a patient from a plan under Home's Current care to that plan's record on Care plans, marked as the current page, and Back returns to Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const carePlan = await createCarePlan(medplum, CARE_PLAN_STATUS.ON_HOLD, {
      title: "Physiotherapy",
    });
    const router = renderRoutes(medplum);

    await user.click(await screen.findByTestId("current-care-plan-view"));

    expect(await screen.findByTestId("care-plan-dialog")).toHaveAccessibleName(
      "Physiotherapy",
    );
    expect(router.state.location.pathname).toBe(routes.CARE_PLANS);
    expect(router.state.location.search).toBe(
      `?tab=current-plans&plan=${carePlan.id}`,
    );
    expect(
      getNavigationLink(screen.getByTestId("sidebar"), routes.CARE_PLANS),
    ).toHaveAttribute("aria-current", "page");
    await act(() => router.navigate(-1));
    expect(await screen.findByTestId("home")).toBeInTheDocument();
  });

  it("opens All records from the sidebar's Health records link, and Back returns to the tab the patient was on", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      `${routes.HEALTH_RECORDS}?tab=allergies`,
    );
    await screen.findByTestId("allergies-empty");

    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_RECORDS),
    );

    expect(router.state.historyAction).toBe("PUSH");
    expect(router.state.location.search).toBe("");
    expect(
      screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-tab`),
    ).toHaveAttribute("aria-selected", "true");
    await act(() => router.navigate(-1));
    expect(router.state.location.search).toBe("?tab=allergies");
    expect(screen.getByTestId("allergies-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("shows none of Home's failed care plan count when the patient opens Health profile", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    let isCarePlanReachable = false;
    interceptSearches(medplum, (search, resourceType) =>
      resourceType === RESOURCE_TYPE.CARE_PLAN && !isCarePlanReachable
        ? Promise.reject(networkFailure())
        : search(),
    );
    renderRoutes(medplum);
    await screen.findByTestId("home-overview-error");
    isCarePlanReachable = true;

    expect(
      await watchForTestIdentifiers(
        [
          "health-profile-error",
          "health-profile-active-care-plans-unavailable",
        ],
        async () => {
          await user.click(
            getNavigationLink(
              screen.getByTestId("sidebar"),
              routes.HEALTH_PROFILE,
            ),
          );
          expect(
            await screen.findByTestId("health-profile-active-care-plans"),
          ).toHaveTextContent("No ongoing plans");
          await screen.findByTestId("health-profile-active-allergies");
        },
      ),
    ).toBe(false);
  });

  it("shows none of Home's earlier failure when the patient comes back to Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    let isRecordReachable = false;
    interceptSearches(medplum, (search) =>
      isRecordReachable ? search() : Promise.reject(networkFailure()),
    );
    renderRoutes(medplum);
    await screen.findByTestId("home-overview-error");
    isRecordReachable = true;
    await leaveHome(user);

    expect(
      await watchForTestIdentifiers(HOME_FAILURE_TEST_IDENTIFIERS, () =>
        returnToHome(user),
      ),
    ).toBe(false);
    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      "No ongoing plans",
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
  });

  it("shows none of a failure that answers after the patient left Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const pendingFailures: (() => void)[] = [];
    let isRecordReachable = false;
    const failLater = (request: () => Promise<Bundle>) =>
      isRecordReachable
        ? request()
        : new Promise<Bundle>((_, reject) => {
            pendingFailures.push(() => reject(networkFailure()));
          });
    interceptSearches(medplum, failLater);
    interceptBatches(medplum, failLater);
    renderRoutes(medplum);
    await waitFor(() =>
      expect(pendingFailures).toHaveLength(
        HOME_REQUEST_COUNT_ON_ARRIVAL + PATIENT_LIST_REQUEST_COUNT,
      ),
    );
    isRecordReachable = true;
    await leaveHome(user);
    await act(async () => {
      for (const failPendingSearch of pendingFailures) {
        failPendingSearch();
      }
    });

    expect(
      await watchForTestIdentifiers(HOME_FAILURE_TEST_IDENTIFIERS, () =>
        returnToHome(user),
      ),
    ).toBe(false);
    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      "No ongoing plans",
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
  });

  it("shows the facts that answered after the patient left Home as soon as they come back", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    const pendingAnswers: (() => void)[] = [];
    let isRecordReachable = false;
    const answerLater = (request: () => Promise<Bundle>) => {
      if (isRecordReachable) {
        return request();
      }
      const answer = request();
      return new Promise<Bundle>((resolve) => {
        pendingAnswers.push(() => resolve(answer));
      });
    };
    interceptSearches(medplum, answerLater);
    interceptBatches(medplum, answerLater);
    renderRoutes(medplum);
    await waitFor(() =>
      expect(pendingAnswers).toHaveLength(
        HOME_REQUEST_COUNT_ON_ARRIVAL + PATIENT_LIST_REQUEST_COUNT,
      ),
    );
    isRecordReachable = true;
    await leaveHome(user);
    await act(async () => {
      for (const answerPendingSearch of pendingAnswers) {
        answerPendingSearch();
      }
    });

    expect(
      await watchForTestIdentifiers(
        [
          "active-care-plans-loading",
          "available-sources-loading",
          "next-visit-loading",
          "current-care-loading",
          "last-received-loading",
        ],
        () => returnToHome(user),
      ),
    ).toBe(false);
    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
  });

  it("lists prescriptions without their clinic and shows an error while the clinics cannot be read, and names the clinic with no error once the patient comes back", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createMedicationRequest(
      medplum,
      "Triamcinolone 0.1% cream",
      "2026-10-20",
      { meta: { source: oakDermatology.address } },
    );
    let areSourcesReachable = false;
    const search = interceptSearches(
      medplum,
      async (searchAgain, resourceType) => {
        if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
          throw networkFailure();
        }
        return addListedOrganizations(
          medplum,
          await searchAgain(),
          resourceType,
        );
      },
    );
    renderRoutes(medplum, routes.MEDICATIONS);
    const firstVisit = await screen.findByTestId("all-medications-record");
    await waitFor(() =>
      expect(search.mock.calls.map(([resourceType]) => resourceType)).toContain(
        RESOURCE_TYPE.LIST,
      ),
    );

    expect(firstVisit).toHaveTextContent("Dr. Mira Synthetic");
    expect(firstVisit).not.toHaveTextContent(oakDermatology.name);
    expect(await screen.findByTestId("medications-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );

    areSourcesReachable = true;
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HOME),
    );
    await screen.findByTestId("home");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    );

    await waitFor(() =>
      expect(screen.getByTestId("all-medications-record")).toHaveTextContent(
        `Dr. Mira Synthetic · ${oakDermatology.name}`,
      ),
    );
    expect(screen.queryByTestId("medications-error")).not.toBeInTheDocument();
  });

  it.each(HEALTH_PROFILE_SECTION_LINKS)(
    "opens the page behind Home's %s link",
    async (_, linkTestIdentifier, path, pageTestIdentifier) => {
      const user = userEvent.setup();
      const router = renderRoutes(new MockClient({ profile: HomerSimpson }));
      const section = await screen.findByTestId("health-profile-section");

      await user.click(within(section).getByTestId(linkTestIdentifier));

      expect(await screen.findByTestId(pageTestIdentifier)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
    },
  );

  it.each(HEALTH_PROFILE_SECTION_LINKS)(
    "opens the page behind Home's %s link with the keyboard",
    async (_, linkTestIdentifier, path, pageTestIdentifier) => {
      const user = userEvent.setup();
      const router = renderRoutes(new MockClient({ profile: HomerSimpson }));
      const section = await screen.findByTestId("health-profile-section");

      await tabUntilFocused(
        user,
        within(section).getByTestId(linkTestIdentifier),
      );
      await user.keyboard("{Enter}");

      expect(await screen.findByTestId(pageTestIdentifier)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
    },
  );

  it("loads Medications again when the patient comes back from Health profile, with a prescription added in between", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    renderRoutes(medplum, routes.MEDICATIONS);
    expect(await listPrescriptionTitles()).toEqual(["Synthetic lisinopril"]);
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_PROFILE),
    );
    await screen.findByTestId("health-profile-active-prescriptions");

    await createMedicationRequest(medplum, "Synthetic metformin", "2026-11-02");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    );

    await waitFor(async () =>
      expect(await listPrescriptionTitles()).toEqual([
        "Synthetic metformin",
        "Synthetic lisinopril",
      ]),
    );
  });

  it("counts the active prescriptions again when the patient comes back to Health profile from Medications", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    renderRoutes(medplum, routes.HEALTH_PROFILE);
    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("1 active prescription");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    );
    await screen.findByTestId("all-medications-list");

    await createMedicationRequest(medplum, "Synthetic metformin", "2026-11-02");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_PROFILE),
    );

    await waitFor(() =>
      expect(
        screen.getByTestId("health-profile-active-prescriptions"),
      ).toHaveTextContent("2 active prescriptions"),
    );
  });

  it("shows none of Medications' earlier failure when the patient comes back from Health profile", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    const prescriptions = failPrescriptionSearchesWhileUnreachable(medplum);
    renderRoutes(medplum, routes.MEDICATIONS);
    await screen.findByTestId("all-medications-unavailable");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_PROFILE),
    );
    await screen.findByTestId(
      "health-profile-active-prescriptions-unavailable",
    );
    prescriptions.areReachable = true;

    expect(
      await watchForTestIdentifiers(
        ["all-medications-unavailable"],
        async () => {
          await user.click(
            getNavigationLink(
              screen.getByTestId("sidebar"),
              routes.MEDICATIONS,
            ),
          );
          expect(await listPrescriptionTitles()).toEqual([
            "Synthetic lisinopril",
          ]);
        },
      ),
    ).toBe(false);
  });

  it("shows none of Health profile's earlier failed prescription count when the patient comes back from Medications", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    const prescriptions = failPrescriptionSearchesWhileUnreachable(medplum);
    renderRoutes(medplum, routes.HEALTH_PROFILE);
    await screen.findByTestId(
      "health-profile-active-prescriptions-unavailable",
    );
    prescriptions.areReachable = true;
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    );
    expect(await listPrescriptionTitles()).toEqual(["Synthetic lisinopril"]);

    expect(
      await watchForTestIdentifiers(
        ["health-profile-active-prescriptions-unavailable"],
        async () => {
          await user.click(
            getNavigationLink(
              screen.getByTestId("sidebar"),
              routes.HEALTH_PROFILE,
            ),
          );
          expect(
            await screen.findByTestId("health-profile-active-prescriptions"),
          ).toHaveTextContent("1 active prescription");
        },
      ),
    ).toBe(false);
  });

  it.each([
    [
      "Medications",
      routes.MEDICATIONS,
      "all-medications-list",
      routes.HEALTH_PROFILE,
      "health-profile-active-prescriptions",
      "all-medications-unavailable",
    ],
    [
      "Health profile",
      routes.HEALTH_PROFILE,
      "health-profile-active-prescriptions",
      routes.MEDICATIONS,
      "all-medications-list",
      "health-profile-active-prescriptions-unavailable",
    ],
  ])(
    "shows that %s could not load, and none of its earlier answer, when its prescriptions cannot be read on the patient's return",
    async (
      _,
      path,
      answerTestIdentifier,
      otherPath,
      otherAnswerTestIdentifier,
      failureTestIdentifier,
    ) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createMedicationRequest(
        medplum,
        "Synthetic lisinopril",
        "2026-10-20",
      );
      const prescriptions = failPrescriptionSearchesWhileUnreachable(medplum);
      prescriptions.areReachable = true;
      renderRoutes(medplum, path);
      await screen.findByTestId(answerTestIdentifier);
      await user.click(
        getNavigationLink(screen.getByTestId("sidebar"), otherPath),
      );
      await screen.findByTestId(otherAnswerTestIdentifier);
      prescriptions.areReachable = false;

      expect(
        await watchForTestIdentifiers([answerTestIdentifier], async () => {
          await user.click(
            getNavigationLink(screen.getByTestId("sidebar"), path),
          );
          expect(
            await screen.findByTestId(failureTestIdentifier),
          ).toBeInTheDocument();
        }),
      ).toBe(false);
    },
  );

  it("loads Medications again when the patient goes back to it from Health profile with the browser's back button", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    const router = renderRoutes(medplum, routes.MEDICATIONS);
    expect(await listPrescriptionTitles()).toEqual(["Synthetic lisinopril"]);
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_PROFILE),
    );
    await screen.findByTestId("health-profile-active-prescriptions");
    await createMedicationRequest(medplum, "Synthetic metformin", "2026-11-02");

    await act(() => router.navigate(-1));

    expect(router.state.location.pathname).toBe(routes.MEDICATIONS);
    await waitFor(async () =>
      expect(await listPrescriptionTitles()).toEqual([
        "Synthetic metformin",
        "Synthetic lisinopril",
      ]),
    );
  });

  it("shows the prescriptions of the patient's return, not the late answer of a visit left before it loaded", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Synthetic lisinopril",
      "2026-10-20",
    );
    const heldSearch = holdFirstPrescriptionSearch(medplum);
    renderRoutes(medplum, routes.MEDICATIONS);
    await screen.findByTestId("all-medications-loading");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HEALTH_PROFILE),
    );
    await screen.findByTestId("health-profile-active-prescriptions");
    await createMedicationRequest(medplum, "Synthetic metformin", "2026-11-02");
    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    );
    await waitFor(async () =>
      expect(await listPrescriptionTitles()).toEqual([
        "Synthetic metformin",
        "Synthetic lisinopril",
      ]),
    );

    await act(async () => {
      await heldSearch.release();
    });

    expect(await listPrescriptionTitles()).toEqual([
      "Synthetic metformin",
      "Synthetic lisinopril",
    ]);
    expect(screen.queryByTestId("medications-error")).not.toBeInTheDocument();
  });

  it("takes a patient from another page to Home with the keyboard", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      "/somewhere-else",
    );

    expect(await screen.findByTestId("not-found")).toBeInTheDocument();
    await tabUntilFocused(user, screen.getByTestId("open-navigation"));
    await user.keyboard("{Enter}");

    const drawer = await screen.findByTestId("navigation-drawer");
    const homeLink = getNavigationLink(drawer, routes.HOME);
    await tabUntilFocused(user, homeLink);
    await user.keyboard("{Enter}");

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });

  it("opens the navigation from the menu button and closes it after a section is chosen", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      "/somewhere-else",
    );

    const openNavigation = await screen.findByTestId("open-navigation");
    expect(openNavigation).toHaveAccessibleName("Open navigation");
    expect(openNavigation).toHaveAttribute("aria-expanded", "false");

    const drawer = await openNavigationDrawer(user);
    expect(drawer).toHaveRole("dialog");
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(drawer).toHaveAccessibleName("Navigation");
    expect(openNavigation).toHaveAttribute("aria-expanded", "true");
    expect(within(drawer).getByTestId("account-name")).toHaveTextContent(
      "Homer Simpson",
    );
    expectAccountAtFoot(drawer);
    await user.click(getNavigationLink(drawer, routes.HOME));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
    await waitFor(() =>
      expect(screen.queryByTestId("navigation-drawer")).not.toBeInTheDocument(),
    );
    expect(openNavigation).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the navigation when the patient chooses the page already open", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(new MockClient({ profile: HomerSimpson }));

    const drawer = await openNavigationDrawer(user);
    await user.click(getNavigationLink(drawer, routes.HOME));

    await waitFor(() =>
      expect(screen.queryByTestId("navigation-drawer")).not.toBeInTheDocument(),
    );
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("stays on the open page without a new history entry when the patient chooses it again", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(new MockClient({ profile: HomerSimpson }));

    const sidebar = await screen.findByTestId("sidebar");
    await user.click(getNavigationLink(sidebar, routes.HOME));

    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("leaves a Cmd-click on a section to the browser and keeps the navigation open", async () => {
    const user = userEvent.setup();
    const router = renderRoutes(
      new MockClient({ profile: HomerSimpson }),
      "/somewhere-else",
    );

    const drawer = await openNavigationDrawer(user);
    const click = recordWhetherNextClickIsLeftToTheBrowser();
    await user.keyboard("{Meta>}");
    await user.click(getNavigationLink(drawer, routes.HOME));
    await user.keyboard("{/Meta}");

    expect(click.isLeftToTheBrowser).toBe(true);
    expect(router.state.location.pathname).toBe("/somewhere-else");
    expect(screen.getByTestId("navigation-drawer")).toBeInTheDocument();
  });

  it("marks the section on screen as the current page", async () => {
    renderRoutes(new MockClient({ profile: HomerSimpson }));

    const sidebar = await screen.findByTestId("sidebar");
    expect(getNavigationLink(sidebar, routes.HOME)).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("marks no section as the current page on a page outside the navigation", async () => {
    renderRoutes(new MockClient({ profile: HomerSimpson }), "/somewhere-else");

    const sidebar = await screen.findByTestId("sidebar");
    expect(getNavigationLink(sidebar, routes.HOME)).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("closes the navigation when the screen grows wide enough to show the sidebar", async () => {
    const user = userEvent.setup();
    const screenWidth = createScreenWidth();
    vi.spyOn(window, "matchMedia").mockReturnValue(screenWidth);
    renderRoutes(new MockClient({ profile: HomerSimpson }));

    await openNavigationDrawer(user);
    act(() => {
      screenWidth.matches = true;
      screenWidth.dispatchEvent(
        Object.assign(new Event("change"), { matches: true }),
      );
    });

    await waitFor(() =>
      expect(screen.queryByTestId("navigation-drawer")).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("open-navigation")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("keeps the navigation on screen and tells the patient when a page fails while it draws", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPrescriptionThatCannotBeDrawn(medplum);

    renderRoutes(medplum, routes.MEDICATIONS);

    const pageError = await screen.findByTestId("page-error");
    expect(pageError).toHaveAttribute("role", "alert");
    expect(
      within(pageError).getByRole("heading", { level: 1 }),
    ).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("main")).toContainElement(pageError);
    expect(
      getNavigationLink(screen.getByTestId("sidebar"), routes.MEDICATIONS),
    ).toHaveAttribute("aria-current", "page");
  });

  it("takes a patient from a page that failed to another page through the navigation", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPrescriptionThatCannotBeDrawn(medplum);
    renderRoutes(medplum, routes.MEDICATIONS);
    await screen.findByTestId("page-error");

    await user.click(
      getNavigationLink(screen.getByTestId("sidebar"), routes.HOME),
    );

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(screen.queryByTestId("page-error")).not.toBeInTheDocument();
  });

  it("draws the page again in place when the patient tries again", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const prescription = await createPrescriptionThatCannotBeDrawn(medplum);
    const historyState = { openedFrom: "synthetic-link" };
    const router = renderRoutes(medplum, {
      pathname: routes.MEDICATIONS,
      state: historyState,
    });
    await screen.findByTestId("page-error");

    await correctPrescription(medplum, prescription);
    await user.click(screen.getByTestId("page-error-retry"));

    expect(await listPrescriptionTitles()).toEqual(["Synthetic amoxicillin"]);
    expect(screen.queryByTestId("page-error")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.MEDICATIONS);
    expect(router.state.location.state).toEqual(historyState);
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("shows a page that failed once the patient comes back to it and it can be drawn", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const prescription = await createPrescriptionThatCannotBeDrawn(medplum);
    renderRoutes(medplum, routes.MEDICATIONS);
    await screen.findByTestId("page-error");
    const sidebar = screen.getByTestId("sidebar");
    await user.click(getNavigationLink(sidebar, routes.HOME));
    await screen.findByTestId("home-greeting");

    await correctPrescription(medplum, prescription);
    await user.click(getNavigationLink(sidebar, routes.MEDICATIONS));

    expect(await listPrescriptionTitles()).toEqual(["Synthetic amoxicillin"]);
    expect(screen.queryByTestId("page-error")).not.toBeInTheDocument();
  });

  it("shows the error on a screen of its own when the app around the page fails", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const { patient } = createPatientWithUnreadableName();

    renderRoutes(new MockClient({ profile: patient }));

    const applicationError = await screen.findByTestId("application-error");
    expect(screen.getByRole("main")).toBe(applicationError);
    expect(
      within(applicationError).getByRole("heading", { level: 1 }),
    ).toHaveTextContent("Something went wrong");
    expect(within(applicationError).getByRole("alert")).toBeInTheDocument();
    expect(
      within(applicationError).getByTestId("application-error-sign-out"),
    ).toBeInTheDocument();
    expect(
      within(applicationError).getByTestId("page-error-retry"),
    ).toHaveFocus();
    expect(screen.queryByTestId("sidebar")).not.toBeInTheDocument();
  });

  it("draws the app again when the patient tries again after the app around the page failed", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const user = userEvent.setup();
    const { patient, reading } = createPatientWithUnreadableName();
    renderRoutes(new MockClient({ profile: patient }));
    const applicationError = await screen.findByTestId("application-error");

    reading.isNameReadable = true;
    await user.click(within(applicationError).getByTestId("page-error-retry"));

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Homer",
    );
    expect(screen.queryByTestId("application-error")).not.toBeInTheDocument();
  });

  it("lets a signed-in patient sign out from the screen shown when the app around the page fails", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const user = userEvent.setup();
    const { patient } = createPatientWithUnreadableName();
    const medplum = new MockClient({ profile: patient });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });
    const router = renderRoutes(medplum);
    const applicationError = await screen.findByTestId("application-error");

    await user.click(
      within(applicationError).getByTestId("application-error-sign-out"),
    );

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expect(screen.queryByTestId("application-error")).not.toBeInTheDocument();
  });

  it.each(FAILURES_ABOVE_THE_PAGES)(
    "shows the error on a screen of its own when %s",
    async (_, failure, createClient) => {
      silenceExpectedRenderError(failure);

      renderRoutes(createClient());

      const applicationError = await screen.findByTestId("application-error");
      expect(screen.getByRole("main")).toBe(applicationError);
      expect(
        within(applicationError).getByRole("heading", { level: 1 }),
      ).toHaveTextContent("Something went wrong");
      expect(within(applicationError).getByRole("alert")).toHaveTextContent(
        "We're sorry, but an unexpected error has occurred.",
      );
      expect(
        within(applicationError).getByTestId("page-error-retry"),
      ).toHaveFocus();
      expect(screen.queryByTestId("session-loading")).not.toBeInTheDocument();
    },
  );

  it.each(FAILURES_ABOVE_THE_PAGES)(
    "loads the portal again when the patient tries again after %s",
    async (_, failure, createClient) => {
      silenceExpectedRenderError(failure);
      const user = userEvent.setup();
      const reload = watchPageReload();
      renderRoutes(createClient());
      const applicationError = await screen.findByTestId("application-error");

      await user.click(
        within(applicationError).getByTestId("page-error-retry"),
      );

      expect(reload).toHaveBeenCalledOnce();
    },
  );

  it.each(FAILURES_ABOVE_THE_PAGES)(
    "lets the patient try again straight away with Enter when %s",
    async (_, failure, createClient) => {
      silenceExpectedRenderError(failure);
      const user = userEvent.setup();
      const reload = watchPageReload();
      renderRoutes(createClient());
      const applicationError = await screen.findByTestId("application-error");
      expect(
        within(applicationError).getByTestId("page-error-retry"),
      ).toHaveFocus();

      await user.keyboard("{Enter}");

      expect(reload).toHaveBeenCalledOnce();
    },
  );
});
