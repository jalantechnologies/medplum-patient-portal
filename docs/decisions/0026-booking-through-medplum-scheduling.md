# 0026. Booking through Medplum's scheduling

Status: Accepted
Date: 2026-12-10

## Context

Sources: Medplum's [scheduling guide](https://www.medplum.com/docs/scheduling) (`Schedule`, `HealthcareService`, `SchedulingParameters`, `Appointment/$find`, `Appointment/$book`) and its [access policies](https://www.medplum.com/docs/access/access-policies) (write constraints); FHIR R4's [`Appointment`](https://hl7.org/fhir/R4/appointment.html), [`Slot`](https://hl7.org/fhir/R4/slot.html), [`Schedule`](https://hl7.org/fhir/R4/schedule.html) and [`HealthcareService`](https://hl7.org/fhir/R4/healthcareservice.html).

- FR8 asks that a patient book a visit at a clinic that allows it, and see it under Upcoming. Today booking means calling the clinic.
- Medplum 5.2 has scheduling, marked beta. A clinic describes a kind of visit as a `HealthcareService`, with its hours in `availableTime` and its length, time zone and the interval its start times fall on in a `SchedulingParameters` extension, and a clinician's calendar as a `Schedule` whose `serviceType` points to the kinds of visit it offers, or to all of them. `GET Appointment/$find` returns the open times of one schedule and one kind of visit as proposed `Appointment`s. `POST Appointment/$book` books one: it creates the booked `Appointment` and a busy `Slot` in one transaction, and refuses a time already taken with "Requested time slot is not available".
- `$book` runs as the user who calls it, so the patient's access policy decides what it may write. It checks only that the time is not taken: not the clinic's hours, the visit's length, or that the time came from `$find`.
- With no `alignmentInterval`, `$find` offers times on the hour only, whatever the visit's length.
- FHIR's `Appointment` has no field for a new or returning patient, and the patient's details are already on their record.
- Decision [0015](0015-naming-each-record-source.md) reads "Received" as the last time any of the patient's records changed, and [0013](0013-one-account-many-sources.md) keeps each record's source in `meta.source`. A booking is a record about the patient that no source sent.
- Decision [0025](0025-family-care-requests-and-limited-access.md) keeps a family member's record read only.

Checked against a local Medplum 5.2.18 server, signed in as Eleanor Walsh from the example data, with a clinician's `Schedule` and two kinds of visit. Every resource the check created was deleted, and the server's policy was put back as it was.

| What Eleanor's token does, under this decision's policy                          | Result                                                |
| -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `$find` for one schedule and one kind of visit, over 14 days                     | The open times, each a proposed `Appointment`         |
| `$book` one of them, for herself                                                 | A booked `Appointment` and a busy `Slot`              |
| `$book` the same time again                                                      | Refused: "Requested time slot is not available"       |
| `$book` four hours at 3 AM on Christmas Day, outside the clinic's hours          | Booked                                                |
| Create a booked `Appointment` on a made-up slot, or on a busy `Slot` she created | Created                                               |
| `$book` for Theo, her dependent                                                  | Forbidden                                             |
| `$book` for herself and Theo together, or for no patient                         | Forbidden                                             |
| Create an `Appointment` with no slot, or a free `Slot`                           | Forbidden                                             |
| Create a busy `Slot` directly                                                    | Created                                               |
| `$book` with a `meta.source` of her choosing                                     | Kept on the booked `Appointment`                      |
| Search her records with `_source:missing=false`                                  | Her imported records, without the booking             |
| Search `HealthcareService` with `_include=HealthcareService:organization`        | The kinds of visit and their clinics                  |
| Read a `Practitioner`                                                            | Forbidden, so a clinician is named by `actor.display` |
| `$find` for a 30-minute visit with an `alignmentInterval` of 30 minutes          | 16 times on a weekday from 9 to 5, instead of 8       |
| Search her booked `Appointment`s whose `date` is the time she booked             | That booking, and none at another time                |

Without `read` and `search` on `Schedule`, `HealthcareService` and `Slot`, `$find` was refused; without `create` on `Appointment` and `Slot`, `$book` was.

## Decision

1. **A booking is an `Appointment` that `$book` creates in Medplum.** The portal lists the clinicians whose `Schedule` is active, with the kinds of visit each offers, asks `$find` for the open times of the kind of visit chosen over the next 14 days, and sends the time chosen to `$book` with the account's own `Patient` and the clinic's `Location` as participants and the kind of visit as `description`. Medplum's own check refuses a time already taken; the portal then loads the open times again and asks for another.
2. **A clinic allows booking by publishing a `Schedule`.** A clinic with no active `Schedule`, or whose schedules offer no active kind of visit, is not listed.
3. **The portal's policy grants what `$book` needs, and no more.** A patient may read and search `Schedule`, `HealthcareService` and `Slot`, which describe a clinic's calendar and no patient. They may create an `Appointment` only for themselves, as the only patient, `booked` and on a slot, and a `Slot` only as `busy`. The family policies grant none of this, so a dependent's record cannot be booked.
4. **Booking is for the account's own record.** On a dependent's record, Home and Appointments offer no booking, and Book an appointment says to choose the account's own record.
5. **A booking carries no `meta.source`, and "Received" counts only records that do.** The search behind "Received" adds `_source:missing=false`, so a visit the patient booked does not move it. This narrows decision 0015's "Received" to imported records, which decision 0013 already requires to carry their source.
6. **The kind of visit is the reason for the visit, and says whether the patient is new or returning.** The patient chooses a kind of visit, such as "Skin concern", instead of typing a reason, and the portal sends its name as the `Appointment`'s `description`. A clinic that books new and returning patients differently publishes a `HealthcareService` for each. The patient's details are not asked again.
7. **Clinic staff see bookings in Medplum's app.** The `Appointment` in Medplum is the booking. Sending it to a clinic's own system is for a Bot or an integration.
8. **A booking whose answer is lost is shown as booked.** When `$book` fails, the portal loads the open times again and searches the patient's booked `Appointment`s at the chosen time. If one is there, `$book` succeeded and only its answer was lost, so the portal shows the visit as booked instead of saying the time was taken, and the patient does not book a second time.
9. **Times fall every 30 minutes in the example data.** Its kinds of visit set `alignmentInterval` to 30 minutes, the visits' length. A clinic that leaves it out gets times on the hour.

## Consequences

- **A patient can book any time, of any length, with any clinician who publishes a schedule.** The portal offers only the times `$find` returns, but someone who sends requests to Medplum's API directly can call `$book` outside the clinic's hours, or skip it and create a booked `Appointment` on a made-up slot or on a busy `Slot` they created first. Medplum's write constraints cannot tell these from a booking the portal makes: `$book` creates the same `Appointment` and `Slot` as the patient. Until bookings go through a Bot (see Alternatives), staff check each new booking in Medplum's app against the clinician's hours, as the README's staff steps say.
- **A patient can block every open time.** A short script can create busy `Slot`s for every clinician's next two weeks, and `$find` then offers no time at all. Staff find these as busy `Slot`s that no `Appointment` points to, and delete each one in Medplum's app. The same Bot would close this, since patients would then need no `Slot` write.
- A `Schedule` that offers all kinds of visit, through Medplum's `all` code, offers every active `HealthcareService` in the project, from every clinic, and its clinician's card names every one of those clinics. A clinic in a project shared with other clinics lists its own kinds of visit instead.
- A booked visit carries no `meta.source`, so on Appointments it shows under "All sources" and under no source, even the clinic it is at: a source names where a record came from, and a booking came from the patient.
- Scheduling is beta in Medplum; a change to `$find` or `$book` may need a change here.
- A clinician is named by the `display` on their schedule's `actor`, since a patient cannot read `Practitioner`. A schedule without one shows "Name not recorded".
- The open times shown are those when the dialog opened. A time taken meanwhile is refused at booking, not hidden earlier.
- Cancelling or moving a booking, holding a time while the patient decides, and booking for a family member are not covered.
- **Deploying this version takes three steps, in order:** update the project's portal policy as the README says (`npm run load:example` finds the policies by name and never changes one), publish the schedules (or load the example data), then deploy. Under the old policy, Book an appointment fails with "Try again" for every patient, since Medplum refuses the search for `Schedule` and `HealthcareService`.

## Alternatives considered

- **Have the portal create the `Appointment` itself, without `$book`.** Rejected: nothing would check that the time is still open, and two patients could book one time. The policy still lets a patient create one directly, because `$book` creates it as the patient; the Consequences set out that risk.
- **A Bot that books on the patient's behalf.** The patient would ask the Bot for a time, and the Bot would check it against the clinic's hours and the visit's length and write the `Appointment` and `Slot` itself, so patients would need no `Appointment` or `Slot` write and could neither book outside the clinic's hours nor block times. Not chosen yet: Bots are a paid feature on Medplum's hosted service. It is the way to close both risks in the Consequences.
- **Ask whether the patient is new or returning, and store it in an extension.** Rejected: FHIR has no field for it, an invented extension would be read by nothing, and a clinic that books them differently already can with two kinds of visit.
- **Let a parent book for a dependent.** Not now: it needs the family policies to allow writing, which decision 0025 kept read only.
