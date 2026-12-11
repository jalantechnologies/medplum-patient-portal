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
import { createMemoryRouter, type InitialEntry } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { TestProviders } from "../../test-providers";
import type { DemoPatient } from "../../types";
import { COPIED_STATUS_MILLISECONDS } from "./landing-content";
import "./landing.page";

const DEMO_PATIENTS: DemoPatient[] = [
  {
    name: "Eleanor Walsh",
    journey: "Three clinics · one active plan",
    record: "Eczema care, a care review to come, records of every kind.",
    sources: ["Oak Dermatology", "Harbor Laboratory"],
    email: "eleanor.walsh@example.com",
    password: "synthetic-password",
  },
  {
    name: "Liam Carter",
    journey: "Seen once",
    record: "One urgent care visit, for strep throat.",
    sources: ["Cedar Urgent Care"],
    email: "liam.carter@example.com",
    password: "synthetic-password",
  },
];

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isSignUpEnabled: true,
  demoPatients: [] as DemoPatient[],
}));

vi.mock("../../configuration", () => ({ configuration: mockedConfiguration }));

const renderPortal = (medplum: MockClient, path: InitialEntry = "/") => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return router;
};

const findDemoSignIn = () => screen.findByTestId("demo-patient-sign-in");

const renderLanding = async () => {
  const router = renderPortal(new MockClient({ profile: null }));
  await screen.findByTestId("landing");
  return router;
};

const allowMotion = () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    Object.assign(matchMedia(query), {
      matches: query === "(prefers-reduced-motion: no-preference)",
    }),
  );
};

const MOTION_ALLOWED_QUERY = "(prefers-reduced-motion: no-preference)";

const controlMotion = (isAllowed: boolean) => {
  const motionQuery = Object.assign(new EventTarget(), {
    matches: isAllowed,
    media: MOTION_ALLOWED_QUERY,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    query === MOTION_ALLOWED_QUERY
      ? (motionQuery as unknown as MediaQueryList)
      : matchMedia(query),
  );
  return (isNowAllowed: boolean) => {
    motionQuery.matches = isNowAllowed;
    motionQuery.dispatchEvent(new Event("change"));
  };
};

const preferReducedMotion = () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    Object.assign(matchMedia(query), {
      matches: query === "(prefers-reduced-motion: reduce)",
    }),
  );
};

const FIRST_SCREEN_TOP = 200;
const BELOW_FIRST_SCREEN_TOP = 5000;

const placeOnScreen = (top: number) => ({
  top,
  bottom: top + 100,
  left: 0,
  right: 0,
  width: 0,
  height: 100,
  x: 0,
  y: top,
  toJSON: () => ({}),
});

const watchSectionsScrollIntoView = (
  isOnFirstScreen: (element: Element) => boolean = () => false,
) => {
  const observer: { reportVisible?: IntersectionObserverCallback } = {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly root = null;
      readonly rootMargin = "";
      readonly scrollMargin = "";
      readonly thresholds = [];
      constructor(callback: IntersectionObserverCallback) {
        observer.reportVisible = callback;
      }
      observe = () => undefined;
      unobserve = () => undefined;
      disconnect = () => undefined;
      takeRecords = () => [];
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return placeOnScreen(
        isOnFirstScreen(this) ? FIRST_SCREEN_TOP : BELOW_FIRST_SCREEN_TOP,
      );
    },
  );
  return (target: Element) =>
    act(() =>
      observer.reportVisible?.(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
};

const listRevealedSections = () =>
  Array.from(document.querySelectorAll("[data-reveal]"));

const finishTourStep = () =>
  fireEvent.animationEnd(screen.getByTestId("tour-progress"));

const expectTourStill = () =>
  expect(screen.queryByTestId("tour-progress")).not.toBeInTheDocument();

const fakeTimers = () =>
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
  });

const readSelectedTab = (tabListName: string) =>
  within(screen.getByRole("tablist", { name: tabListName }))
    .getAllByRole("tab")
    .find((tab) => tab.getAttribute("aria-selected") === "true");

beforeEach(() => {
  mockedConfiguration.isSignUpEnabled = false;
  mockedConfiguration.demoPatients = DEMO_PATIENTS;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Landing", () => {
  it("says what the portal is and who it is for before any form, with one main landmark and one top heading", async () => {
    await renderLanding();

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Your health, connected",
    );
    expect(screen.getByRole("main")).toHaveTextContent(
      "One account for the records of every clinic and hospital you visit. Each record shows where it came from.",
    );
    const hero = screen.getByRole("region", {
      name: "Your health, connected",
    });
    expect(
      within(hero).getByTestId("landing-audience-patients"),
    ).toHaveTextContent("For patients");
    expect(
      within(hero).getByTestId("landing-audience-developers"),
    ).toHaveTextContent("For developers");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("gives every section a heading", async () => {
    await renderLanding();

    for (const sectionName of [
      "Your health, connected",
      "What you find inside",
      "Try a demo patient",
      "Open source, built on Medplum",
    ]) {
      expect(
        within(screen.getByRole("region", { name: sectionName })).getByRole(
          "heading",
          { name: sectionName },
        ),
      ).toBeInTheDocument();
    }
  });

  it("says every record is synthetic, on the first page and in its footer", async () => {
    await renderLanding();

    expect(
      screen.getByTestId("landing-synthetic-data-notice"),
    ).toHaveTextContent("Prototype · Synthetic data");
    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "Prototype · all data shown is synthetic. Not a medical service. For a medical emergency, call 911.",
    );
    expect(
      screen.getByRole("region", { name: "Try a demo patient" }),
    ).toHaveTextContent("Pick a journey. Every record is synthetic.");
  });

  it("names each page a patient finds inside, one line each", async () => {
    const user = userEvent.setup();
    await renderLanding();

    const tabs = within(
      screen.getByRole("tablist", { name: "Pages in the portal" }),
    ).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Home",
      "Health profile",
      "Appointments",
      "Medications",
      "Test results",
      "Health records",
      "Care plans",
      "People & access",
    ]);

    await user.click(screen.getByRole("tab", { name: "Medications" }));

    expect(
      within(
        screen.getByRole("region", { name: "What you find inside" }),
      ).getByRole("tabpanel"),
    ).toHaveTextContent(
      "Medications. Your prescriptions, each with the clinic and the clinician that sent it.",
    );
  });

  it("moves the tour by keyboard", async () => {
    const user = userEvent.setup();
    await renderLanding();

    act(() => screen.getByRole("tab", { name: "Home" }).focus());
    await user.keyboard("{ArrowRight}");

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(screen.getByRole("tab", { name: "Health profile" })).toHaveFocus();
  });

  it("moves the tour to the next page on its own when motion is allowed, until the visitor points at it", async () => {
    allowMotion();
    await renderLanding();

    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );

    fireEvent.mouseEnter(screen.getByTestId("page-tour"));
    expectTourStill();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("stops the tour once the visitor moves focus into it", async () => {
    allowMotion();
    await renderLanding();

    fireEvent.focus(screen.getByRole("tab", { name: "Home" }));
    expectTourStill();

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");
  });

  it("keeps the tour still when the visitor prefers reduced motion", async () => {
    await renderLanding();

    expectTourStill();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");
  });
  it("moves between demo patients with the arrow keys, wrapping at either end", async () => {
    const user = userEvent.setup();
    await renderLanding();
    const eleanorTab = screen.getByRole("tab", { name: /Eleanor Walsh/ });

    act(() => eleanorTab.focus());
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("tab", { name: /Liam Carter/ })).toHaveFocus();
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Liam Carter");
    expect(screen.getByTestId("demo-patient-email")).toHaveTextContent(
      "liam.carter@example.com",
    );

    await user.keyboard("{ArrowDown}");
    expect(eleanorTab).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Liam Carter");
    expect(
      screen
        .getAllByRole("tab", { selected: false })
        .map((tab) => tab.tabIndex),
    ).not.toContain(0);
  });

  it("lists every demo patient with their journey and email", async () => {
    await renderLanding();

    const tabs = within(
      screen.getByRole("tablist", { name: "Demo patients" }),
    ).getAllByRole("tab");
    expect(tabs).toHaveLength(DEMO_PATIENTS.length);
    DEMO_PATIENTS.forEach((patient, index) => {
      expect(tabs[index]).toHaveTextContent(patient.name);
      expect(tabs[index]).toHaveTextContent(patient.journey);
      expect(tabs[index]).toHaveTextContent(patient.email);
    });
  });

  it("shows the chosen demo patient's record, and their email and password as plain text that nothing hides from screen readers", async () => {
    const user = userEvent.setup();
    await renderLanding();

    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    const panel = screen.getByTestId("demo-patient-panel");
    expect(within(panel).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Liam Carter",
    );
    expect(panel).toHaveTextContent("One urgent care visit, for strep throat.");
    const email = within(panel).getByTestId("demo-patient-email");
    const password = within(panel).getByTestId("demo-patient-password");
    expect(email).toHaveTextContent("liam.carter@example.com");
    expect(password).toHaveTextContent("synthetic-password");
    expect(email.tagName).toBe("CODE");
    expect(email.closest("[aria-hidden=true]")).toBeNull();
    expect(password.closest("[aria-hidden=true]")).toBeNull();
    expect(panel).toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("leaves out the shared password line when there is only one demo patient", async () => {
    mockedConfiguration.demoPatients = [DEMO_PATIENTS[0]];
    await renderLanding();

    expect(screen.getByTestId("demo-patient-panel")).not.toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("leaves out the shared password line when demo patients have different passwords", async () => {
    mockedConfiguration.demoPatients = [
      DEMO_PATIENTS[0],
      { ...DEMO_PATIENTS[1], password: "another-synthetic-password" },
    ];
    await renderLanding();

    expect(screen.getByTestId("demo-patient-panel")).not.toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("signs in as the chosen demo patient with one click and lands on Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockResolvedValue({ login: "synthetic-login", code: "synthetic-code" });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    const router = renderPortal(medplum);

    await user.click(await screen.findByRole("tab", { name: /Liam Carter/ }));
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(startLogin).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "liam.carter@example.com",
        password: "synthetic-password",
      }),
    );
  });

  it("opens Home at its top after a demo sign-in from further down the first page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockResolvedValue({
      login: "synthetic-login",
      code: "synthetic-code",
    });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderPortal(medplum);

    await user.click(await findDemoSignIn());

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it("says why a demo sign-in failed and stays on the first page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await screen.findByTestId("demo-patient-sign-in"));

    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("landing")).toBeInTheDocument();
  });

  it("copies a demo patient's email and says it did", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-email-copy"));

    expect(writeText).toHaveBeenCalledWith("eleanor.walsh@example.com");
    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      "Copied",
    );
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("Copied");
  });

  it("says to select the text when the browser refuses to copy it", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("Clipboard blocked"),
    );
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-password-copy"));

    expect(
      await screen.findByTestId("demo-patient-password-copy-error"),
    ).toHaveTextContent("Could not copy. Select the text to copy it.");
    expect(screen.getByTestId("demo-patient-password-copy")).toHaveTextContent(
      "Copy",
    );
  });

  it("shows no demo patient, and no way to one, when the demo setting is off", async () => {
    mockedConfiguration.demoPatients = [];
    await renderLanding();

    expect(
      screen.queryByRole("tablist", { name: "Demo patients" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Try a demo patient" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("try-demo-patient")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-header-demo-patients"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-synthetic-demo-data"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-synthetic-data-notice"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-footer-notice"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).not.toHaveTextContent(/synthetic/i);
    expect(screen.getByTestId("landing")).not.toHaveTextContent(/example\.com/);
  });

  it.each(["demo", "inside", "developers"])(
    "brings a visitor who opens the address of the %s section to that section",
    async (sectionIdentifier) => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
      renderPortal(new MockClient({ profile: null }), `/#${sectionIdentifier}`);
      await screen.findByTestId("landing");

      await waitFor(() =>
        expect(scrollIntoView.mock.contexts).toContain(
          document.getElementById(sectionIdentifier),
        ),
      );
    },
  );

  it("leaves a visitor at the top of the first page when its address names no section", async () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    await renderLanding();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("takes a visitor to the demo patients from the first screen", async () => {
    await renderLanding();

    expect(screen.getByTestId("try-demo-patient")).toHaveAttribute(
      "href",
      "#demo",
    );
    expect(screen.getByTestId("landing-header-demo-patients")).toHaveAttribute(
      "href",
      "#demo",
    );
    expect(screen.getByTestId("demo-patients")).toHaveAttribute("id", "demo");
  });

  it("offers Create account only when sign-up is on", async () => {
    const user = userEvent.setup();
    mockedConfiguration.isSignUpEnabled = true;
    const router = await renderLanding();

    await user.click(screen.getByTestId("landing-create-account"));

    expect(router.state.location.pathname).toBe(routes.SIGN_UP);
  });

  it("offers no Create account when sign-up is off", async () => {
    await renderLanding();

    expect(
      screen.queryByTestId("landing-create-account"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("landing")).not.toHaveTextContent(
      "Create account",
    );
  });

  it.each(["landing-sign-in", "landing-header-sign-in"])(
    "takes a visitor to sign in from %s",
    async (testIdentifier) => {
      const user = userEvent.setup();
      const router = await renderLanding();

      await user.click(screen.getByTestId(testIdentifier));
      expect(await screen.findByTestId("email")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    },
  );

  it("takes a visitor from the tour's Book appointment to sign in", async () => {
    const user = userEvent.setup();
    const router = await renderLanding();

    await user.click(screen.getByRole("tab", { name: "Appointments" }));
    await user.click(screen.getByTestId("tour-book-appointment"));

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("links the open-source facts for developers", async () => {
    await renderLanding();

    const developers = screen.getByRole("region", {
      name: "Open source, built on Medplum",
    });
    expect(developers).toHaveTextContent("Apache License 2.0");
    expect(
      within(developers).getByRole("link", { name: "The code" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/jalantechnologies/medplum-patient-portal",
    );
    expect(
      within(developers).getByRole("link", { name: "The README's steps" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/jalantechnologies/medplum-patient-portal#getting-started",
    );
  });

  it("sends a signed-in patient who opens the portal's address straight to Home", async () => {
    renderPortal(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(screen.queryByTestId("landing")).not.toBeInTheDocument();
  });

  it("keeps each section below the first screen hidden until it scrolls into view, when motion is allowed", async () => {
    allowMotion();
    const scrollIntoView = watchSectionsScrollIntoView();
    await renderLanding();
    const sections = listRevealedSections();

    expect(sections.length).toBeGreaterThan(1);
    expect(document.documentElement).toHaveClass("rv-on");
    sections.forEach((section) => expect(section).not.toHaveClass("is-in"));

    scrollIntoView(sections[0]);

    expect(sections[0]).toHaveClass("is-in");
    expect(sections[1]).not.toHaveClass("is-in");
  });

  it("shows a section already on the first screen at once, without waiting for it to scroll into view", async () => {
    allowMotion();
    watchSectionsScrollIntoView(
      (element) => element === document.querySelector("[data-reveal]"),
    );
    await renderLanding();
    const [firstSection, ...laterSections] = listRevealedSections();

    expect(document.documentElement).toHaveClass("rv-on");
    expect(firstSection).toHaveClass("is-in");
    laterSections.forEach((section) =>
      expect(section).not.toHaveClass("is-in"),
    );
  });

  it("stops hiding sections once the visitor leaves the first page", async () => {
    const user = userEvent.setup();
    allowMotion();
    watchSectionsScrollIntoView();
    await renderLanding();
    expect(document.documentElement).toHaveClass("rv-on");

    await user.click(screen.getByTestId("landing-sign-in"));

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("rv-on");
  });

  it("shows every section at once when the visitor prefers reduced motion", async () => {
    preferReducedMotion();
    watchSectionsScrollIntoView();
    await renderLanding();

    expect(document.documentElement).not.toHaveClass("rv-on");
    listRevealedSections().forEach((section) =>
      expect(section).toHaveClass("is-in"),
    );
  });

  it("clears an earlier sign-in error once the visitor tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin")
      .mockRejectedValueOnce(new Error("Email or password is invalid"))
      .mockReturnValueOnce(new Promise(() => undefined));
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    expect(
      screen.queryByTestId("demo-patient-sign-in-error"),
    ).not.toBeInTheDocument();
  });

  it("ignores Sign in as while the sign-in runs, and keeps it focusable", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockReturnValue(new Promise(() => undefined));
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    const signInButton = screen.getByTestId("demo-patient-sign-in");
    expect(signInButton).toHaveAttribute("aria-disabled", "true");
    expect(signInButton).toHaveAttribute("aria-busy", "true");
    expect(signInButton).toBeEnabled();
    expect(signInButton).toHaveFocus();
    expect(startLogin).toHaveBeenCalledTimes(1);
  });

  it("keeps focus on Sign in as when the sign-in fails, beside its message", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await findDemoSignIn());

    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeVisible();
    expect(screen.getByTestId("demo-patient-sign-in")).toHaveFocus();
  });

  it("drops a sign-in error once the visitor chooses another demo patient", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    expect(
      screen.queryByTestId("demo-patient-sign-in-error"),
    ).not.toBeInTheDocument();
  });

  it("goes back to Copy a moment after copying", async () => {
    fakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-email-copy"));
    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      "Copied",
    );
    act(() => vi.advanceTimersByTime(COPIED_STATUS_MILLISECONDS));

    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      "Copy",
    );
    expect(screen.getAllByRole("status")[0]).toBeEmptyDOMElement();
  });

  it.each(["Pages in the portal", "Demo patients"])(
    "keeps the page from scrolling when the arrow keys move between %s",
    async (tabListName) => {
      await renderLanding();
      const [firstTab] = within(
        screen.getByRole("tablist", { name: tabListName }),
      ).getAllByRole("tab");

      expect(fireEvent.keyDown(firstTab, { key: "ArrowDown" })).toBe(false);
    },
  );

  it("jumps to the first and last page of the tour with Home and End", async () => {
    const user = userEvent.setup();
    await renderLanding();

    act(() => screen.getByRole("tab", { name: "Health profile" }).focus());
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "People & access" })).toHaveFocus();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "People & access",
    );

    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Home" })).toHaveFocus();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");
  });

  it("lets a keyboard reach the tour's page after its tabs", async () => {
    await renderLanding();

    expect(
      within(
        screen.getByRole("region", { name: "What you find inside" }),
      ).getByRole("tabpanel"),
    ).toHaveAttribute("tabindex", "0");
  });

  it("pauses and plays the tour from its button", async () => {
    allowMotion();
    await renderLanding();

    fireEvent.click(screen.getByTestId("tour-pause"));
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Play tour");
    expectTourStill();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");

    fireEvent.click(screen.getByTestId("tour-pause"));
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Pause tour");
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("puts the pause button before the tour, so it is reached before the changing page", async () => {
    allowMotion();
    await renderLanding();

    expect(
      screen
        .getByTestId("tour-pause")
        .compareDocumentPosition(screen.getByTestId("page-tour")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("offers no pause button when the tour cannot move on its own", async () => {
    await renderLanding();

    expect(screen.queryByTestId("tour-pause")).not.toBeInTheDocument();
  });

  it("stops the tour when the visitor turns on reduced motion while the page is open", async () => {
    const setMotionAllowed = controlMotion(true);
    await renderLanding();

    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    act(() => setMotionAllowed(false));
    expectTourStill();

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(screen.queryByTestId("tour-pause")).not.toBeInTheDocument();
  });

  it("starts the tour when the visitor turns off reduced motion while the page is open", async () => {
    const setMotionAllowed = controlMotion(false);
    await renderLanding();

    act(() => setMotionAllowed(true));
    finishTourStep();

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("draws the chosen demo patient's initials, and keeps the initials in the list from screen readers", async () => {
    const user = userEvent.setup();
    await renderLanding();

    expect(screen.getByTestId("demo-patient-initials")).toHaveTextContent("EW");
    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    expect(screen.getByTestId("demo-patient-initials")).toHaveTextContent("LC");
    expect(
      screen.getByRole("tab", { name: /Liam Carter/ }),
    ).not.toHaveAccessibleName(/^LC/);
  });
});
