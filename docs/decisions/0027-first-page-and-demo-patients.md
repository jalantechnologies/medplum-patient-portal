# 0027. First page and demo patients

Status: Accepted
Date: 2026-12-11

## Context

- Until now, anyone who opened the portal without signing in got the sign-in form at once, with nothing to say what the portal is or that it is open source. A visitor to the demo also had to find the demo patients' emails and password in the README ([#113](https://github.com/jalantechnologies/medplum-patient-portal/issues/113)).
- The design was chosen beforehand, as finished code: a React page with its own stylesheet. It has what the portal is, a tour of eight pages drawn with Eleanor Walsh's example records, the demo patients with their emails and password, and a section for developers. As delivered, its sign-in buttons are links to the demo's address, its demo patients and password are written into the page, and it has no way to create an account.
- The demo patients' emails and their shared password are already public: the README publishes them so that anyone can try the demo ([0023](0023-hosting-the-demo-on-cloudflare-pages.md)). A copy of the portal run by a clinic has no demo patients, and must not show ours.
- The portal has no server of its own ([0001](0001-frontend-only-app-on-medplum.md)), so whatever the first page lists has to be known when the app is built. Medplum tells a visitor who has not signed in nothing about the project's patients.
- Base Web cannot reproduce the design: `Block` sets no rounded corners, and the design has its own fonts, a sticky header and animations as sections scroll into view. A first attempt rebuilt it in Base Web, and looked visibly different.

## Decision

- **A first page at the portal's address.** A visitor who has not signed in and opens `/` sees the first page; a signed-in patient at `/` sees Home, as before. Every other page of the portal still sends a visitor who has not signed in to the sign-in page. The sign-in page, the page to create an account and the signed-in pages stay as they are.
- **The design's own markup and stylesheet.** The first page is the chosen design's page, in `pages/landing/`, with its markup, drawings and stylesheet as delivered, and every rule scoped under the page's own `landing` class, so that nothing reaches the portal's other pages. Its class names and element identifiers keep the design's spelling (`hdr`, `btn-pri`, `pav`), so that its stylesheet works unchanged. Its fonts, Inter and JetBrains Mono, are bundled from npm, Latin letters only, rather than loaded from Google Fonts. Its code otherwise follows `AGENTS.md`: full names, no comments, small functions, and the shared `visually-hidden` class for text only screen readers read. Its drawings set their shades, the positions of their parts, such as where a result sits in its range, and their animation delays inline, as the design does, since those values come from each record. This is the one exception to rules 16 and 17, and to rule 1 for class names and element identifiers. The page is loaded only when a visitor who has not signed in opens it, so the signed-in portal carries none of its code, styles or fonts. A browser that still runs the previous build when a new one is deployed cannot fetch the old build's file for the page, so it reloads once to run the new build; if the file is still missing after that, it shows the error page instead of reloading again.
- **Only what the design cannot do changes.** Its sign-in links, the tour's "Book appointment" among them, open the portal's own sign-in page. "Book appointment" is kept for booking, which the portal is gaining in its own change. "Create account" appears beside them when sign-up is on. Each demo patient's "Sign in as" signs in with the same request as the sign-in page, and lands on Home. A failed copy or a failed sign-in says so, which the design does not. The tour has a button to pause and play it, which WCAG 2.2.2 asks of anything that moves on its own, and the Home and End keys move to the first and last tab.
- **Demo patients from one setting.** `VITE_DEMO_PATIENTS` holds a JSON list of the demo patients, each with their name, journey, what their record shows, the names of their sources, their email and their password. It is read and checked once, when the app starts: blank or missing means no demo patients, and the page then shows no demo section, link or label, and neither the "Prototype · Synthetic data" bar nor the footer's line that all data is synthetic. A value that is not such a list stops the app with a message that names the setting.

## Consequences

- The first page looks as the chosen design does, and changing its look means changing its stylesheet, not Base Web's theme. Its colors and sizes are the design's own, not the theme's tokens.
- Signing out on Home now shows the first page, since Home's address is `/`. Signing out on any other page still shows the sign-in page.
- When the setting lists anyone, their emails and passwords are part of the built app, readable by anyone who opens it. That is the point for the demo, whose passwords the README publishes. The README says to list only accounts whose passwords are meant to be public.
- Whoever deploys the demo keeps `VITE_DEMO_PATIENTS` in step with the example data. A demo patient whose account does not exist shows the sign-in error under its button.
- The app gains two dependencies, `@fontsource/inter` and `@fontsource/jetbrains-mono`, so the page makes no request to a third party.

## Alternatives considered

- **Rebuild the design in Base Web.** Keeps rules 16 and 17 without an exception. Tried first and rejected: without rounded corners, the design's fonts and its animations, it looked visibly different from the design that was chosen.
- **Serve the design's built site as delivered.** No code to port. Rejected: its sign-in buttons only link to the demo, a clinic's copy would list our demo patients, and it cannot offer "Create account".
- **A separate site for the first page.** Rejected: two sites to build and deploy, and the sign-in links would leave one site for another.
- **Demo patients written into the code**, as the design has them. Rejected: every copy of the portal, including a clinic's, would list our demo patients unless someone changed the code.
- **Demo patients read from Medplum.** Rejected: Medplum tells a visitor who has not signed in nothing about the project's patients, and no API returns a password.
