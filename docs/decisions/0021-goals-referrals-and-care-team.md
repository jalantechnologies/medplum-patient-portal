# 0021. Goals, referrals and orders, and the care team

Status: Accepted
Date: 2026-12-04

## Context

Source: Medplum's [planning steps](https://www.medplum.com/ai/planning.md) and [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-04 on the web: access is enforced by the access policy, never by filtering in the app, and no code is invented.

- [FR9](../product-requirements.md#fr9-care-plans-and-referrals) and [#35](https://github.com/jalantechnologies/medplum-patient-portal/issues/35) ask for the Goals, Referrals & orders and Care team tabs of the Care plans & referrals page ([0019](0019-care-plans-page.md)), with "All sources". Care team lists Dr. Mira Chen at Oak Dermatology and Dr. Lena Park at Maple Dental; Goals and Referrals & orders show each record with its source and dates. The prototype shows each clinician with their clinic and role, and a "Contact clinic" button, which messaging ([#34](https://github.com/jalantechnologies/medplum-patient-portal/issues/34)) delivers.
- FHIR R4 ([Goal](https://hl7.org/fhir/R4/goal.html), [ServiceRequest](https://hl7.org/fhir/R4/servicerequest.html), [CareTeam](https://hl7.org/fhir/R4/careteam.html)), read in `@medplum/fhirtypes` and Medplum's search parameters (`@medplum/definitions`):
  - A `Goal` has a `lifecycleStatus` (`proposed`, `planned`, `accepted`, `active`, `on-hold`, `completed`, `cancelled`, `entered-in-error`, `rejected`) and, apart from it, an `achievementStatus` such as "In progress" or "Achieved". Its `description` names it; it has a start (`startDate`, searched as `start-date`, or `startCodeableConcept`), targets with a due date or a duration, a `statusDate` and who expressed it (`expressedBy`).
  - A `ServiceRequest` is a referral or an order. Its `status` is `draft`, `active`, `on-hold`, `revoked`, `completed`, `entered-in-error` or `unknown`; its `intent` says whether it was ordered (`order`, `original-order`, `reflex-order`, `filler-order`, `instance-order`), planned or directed (`plan`, `directive`), or only suggested (`proposal`, `option`). It is dated by `authoredOn` (searched as `authored`) and may say when it should happen (`occurrence[x]`), who asked (`requester`) and who should do it (`performer`).
  - A `CareTeam` has an optional `status` (`proposed`, `active`, `suspended`, `inactive`, `entered-in-error`), a `period` (searched as `date`), and `participant` entries, each a `member` (a practitioner, a practitioner's role, the patient, a relative, an organization or another care team) with its `role` and its own `period`.
  - Each type's `patient` search parameter is its `subject` when that is a patient.
- The patient's access policy grants none of the three types yet ([0010](0010-patient-access-policy.md)).

## Decision

1. **Goals** lists every goal of the patient's except one entered in error, newest start first, then goals with no start date. Each shows its description, its source and who expressed it, a tag for its lifecycle status and one for its achievement status, then when it started, its targets with their due dates, when its status last changed, when the portal received it, and its notes.
2. **Referrals & orders** lists every referral and order except a draft, one entered in error, and a proposal or an option, which were only suggested. It lists newest first by when the request was written, then undated ones. Each shows what was asked for, its source and who asked, a status tag ("Open" for `active`, "On hold", "Completed", "Canceled" for `revoked`, "Status unknown"), when it was requested, when it should happen, who should do it, why, the patient's instructions, when the portal received it, and its notes. A request the clinic says must not be done reads "Do not:" before its name, as a care plan's step does.
3. **Care team** lists the clinicians on the patient's care teams, except teams `proposed`, `inactive` or entered in error; a team with no status, which FHIR allows, is read like an active one: each participant whose member is a `Practitioner` or a `PractitionerRole`, named on its reference or kept inside the team, with the clinic the team came from and the participant's role. A clinician on several teams of one clinic is listed once, with each role once. The patient, relatives, organizations, nested teams, members of unknown kind, members whose participation has not started or has ended, and every member of a team whose own period has not started or has ended are not listed, each date read on the patient's own calendar at the moment the tab is drawn.
4. The three tabs are part of the page's address (`/care-plans?tab=goals`), and narrow to one source under "All sources", as the plans do. Goals and Care team search by source only: FHIR gives `Goal` and `CareTeam` no `code` to search their text by. Their lists come from `GoalProvider`, `ServiceRequestProvider` and `CareTeamProvider`, on the page's route.
5. The access policy grants `search` on `Goal`, `ServiceRequest` and `CareTeam`, each limited by `patient=%patient`, and nothing else.

## Consequences

- A proposed, rejected or canceled goal is listed, with its tag, so the patient sees every goal a clinic shared, not only current ones. So is a completed or canceled referral.
- A care team `proposed` or `inactive` adds no one to Care team. A team with no status adds its clinicians, and its dates decide who is current. Each status left out is its own `status:not` filter: Medplum's server reads one `:not` with several values as `NOT (status IN (…))`, which also drops a team with no status, and one with a single value as `IS DISTINCT FROM`, which keeps it (checked on a local Medplum 5.2.18 server).
- A team still marked `active` after its period has ended adds no one either, since a clinic may not update the status when a team ends.
- A clinician named only by a reference, with no name on it, is not listed: reading each practitioner would need `read` on `Practitioner` and `PractitionerRole`, which is left for later, as for a care plan's author.
- When a page of care teams names no clinician not listed yet but more teams remain, Care team reads the next page on its own: on opening, so it never says no one is listed while a later page has clinicians, and after "Show more", so each press adds a clinician or ends the list.
- A page left open past midnight leaves out a clinician whose part ended the day before as soon as the care team is drawn again, such as when the patient opens another tab and comes back; until something on the page changes, the list on screen stays as it was.
- A clinician named as a `Practitioner` on one team and through a `PractitionerRole` on another team of the same clinic is listed twice: telling them apart needs the role's own record, which the access policy does not grant.
- "Contact clinic" comes with messaging ([#34](https://github.com/jalantechnologies/medplum-patient-portal/issues/34)).
- The README's list of what a patient may see names goals, referrals and orders, and care teams, and a project admin updates the policy in Medplum.

## Alternatives considered

- **Only open referrals, as the prototype's empty state says.** Not chosen: a completed referral is still the patient's record, and a status tag keeps open ones apart.
- **Only active goals.** Not chosen: a completed goal shows progress, and its tag says it is finished.
- **One card per care team, with its members.** Not chosen: a clinician on several teams of one clinic would show several times, and the prototype shows one card per clinician.
- **Every participant, the patient and relatives included.** Not chosen: the tab is for the people who treat the patient.
- **`_compartment=%patient` in the policy.** Not chosen, as in [0010](0010-patient-access-policy.md): it also reaches records in which the patient is only a participant or a performer.
- **Reading each member's `Practitioner` through `_include`.** Not chosen for now: it widens the policy to every clinician in the project, for names that the example data and most clinics send on the reference.
