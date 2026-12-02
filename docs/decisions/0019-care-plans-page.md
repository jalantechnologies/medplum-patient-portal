# 0019. The Care plans page

Status: Accepted
Date: 2026-11-24

## Context

Source: Medplum's [planning steps](https://www.medplum.com/ai/planning.md) and [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-11-24 on the web. The page reads `CarePlan` only, which the patient's access policy already lets them read for Home ([0010](0010-patient-access-policy.md)), so it adds no resource type, profile or access rule.

- [FR9](../product-requirements.md#fr9-care-plans-and-referrals) and [#62](https://github.com/jalantechnologies/medplum-patient-portal/issues/62) ask for a Care plans & referrals page with Current plans and Past plans, a plan's title, clinic, clinician and status, its plan and next steps, its dates and source, and its record. The prototype shows "Ongoing in source" for a current plan.
- FHIR R4 gives a `CarePlan` one of seven statuses: `draft`, `active`, `on-hold`, `revoked` ("terminated prior to reaching completion"), `completed`, `entered-in-error` and `unknown` ([CarePlan.status](https://hl7.org/fhir/R4/careplan-definitions.html#CarePlan.status)). Home already leaves out a draft, which is not yet meant to be acted on, and a plan entered in error.
- A plan's own words are its `description`. Its planned steps are its `activity` entries, each described in `activity.detail` (`description`, `code` and a scheduled time) or by a reference to another record, such as an appointment.
- Home's Current care lists up to three plans through `CarePlanProvider`, which wraps every signed-in page so Home does not show "Loading…" on each return ([0011](0011-shared-data-across-pages.md)). A page's own lists sit on its route, so that each visit asks again.

## Decision

1. **Current plans** lists plans that are `active` or `on-hold`. **Past plans** lists plans that are `completed`, `revoked` or `unknown`. Draft plans and plans entered in error show on neither, as on Home. Both tabs list newest first and narrow to one source under "All sources"; they have no search box.
2. A plan's tag reads "Ongoing in source" when `active`, "On hold", "Completed", "Stopped early" when `revoked`, and "Status unknown". Home's Current care uses the same words, from the same summary, so a plan reads the same everywhere and a revoked plan never reads as completed.
3. **Plan and next steps** shows the plan's `description` as the clinic wrote it, then, for a current plan, each planned activity that is not yet done or called off (not `completed`, `stopped`, `cancelled` or `entered-in-error`): its own description, else the name of its code, else the name on the record it refers to, else "Planned activity", with its scheduled date, or its schedule in words, when it has one. An activity the plan says must not be done (`doNotPerform`) reads "Do not:" before its name, so it never reads as a step to take. A plan that has ended has no next steps. **Dates and source** shows the dates the plan applies (its `period`), when it was recorded (its `created` date, when it has one), its source and when the portal received it. **View record** opens the plan's record, as Health records does.
4. The tab and an opened record are part of the page's address (`/care-plans?tab=past-plans&plan=…`). Each plan under Home's Current care has "View record", which opens Care plans on that plan's tab with its record open.
5. The page's two lists come from `CarePlanListProvider`, on the page's route. `CarePlanProvider` keeps only what Home reads.

## Consequences

- A paused plan is current: the patient is still under it.
- A plan's clinician is the name on its `author` reference, else the name of an author the plan keeps inside itself. An author named only by a reference, with no name, shows no clinician: FHIR R4 gives `CarePlan` no search parameter for its author, so Medplum cannot send the author with the plan, and reading each author on its own is left for later.
- Home's tags change from FHIR's own words ("Active", "Revoked") to the page's words.
- A plan's record is found in the open tab's list. A plan opened from an address that is not on the tab's first page, or not under the chosen source, opens once the patient lists more or clears the source.
- Goals, Referrals & orders and Care team ([#35](https://github.com/jalantechnologies/medplum-patient-portal/issues/35)), "Ask about this plan" ([#41](https://github.com/jalantechnologies/medplum-patient-portal/issues/41)) and "Open visit note" ([#36](https://github.com/jalantechnologies/medplum-patient-portal/issues/36)) add to this page later.

## Alternatives considered

- **Only `active` under Current plans.** Not chosen: a plan on hold has not ended, and listing it with finished plans would hide care the patient is still under.
- **"Historical" for every past plan, as the prototype's Past plans tab shows.** Not chosen: it hides whether a plan was completed or stopped early, which the issue asks the page to keep apart.
- **The two lists in `CarePlanProvider`.** Not chosen: that provider outlives the page, and a list it held would show again on the next visit without asking Medplum.
- **"Recorded" for the plan's period, as the prototype labels its date.** Not chosen: in FHIR a plan's `period` is when it applies, and the date it was recorded is `created`, so a patient would read the start of the plan as the day the clinic wrote it down.
- **Home linking to the plan's tab only.** Not chosen: the patient would have to find the plan again in the list.
