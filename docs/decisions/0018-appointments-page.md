# 0018. The Appointments page

Status: Accepted
Date: 2026-11-28

## Context

Source: Medplum's [planning steps](https://www.medplum.com/ai/planning.md) and [rules for applications](https://www.medplum.com/ai/medplum-rules.md). The page reads `Appointment`, which the patient's access policy already lets them search for Home's next visit ([0010](0010-patient-access-policy.md)), and the `Location` each visit takes place at, which the policy did not grant.

- [FR8](../product-requirements.md#fr8-appointments) and [#32](https://github.com/jalantechnologies/medplum-patient-portal/issues/32) ask for an Appointments page with Upcoming and Past visits, narrowed by "All sources". Each visit shows what it is for, its date and time in the patient's time zone, the clinician, the clinic and its address, its status, and "Details & preparation". Home's next visit opens that visit on the page.
- FHIR R4 gives an `Appointment` one of ten statuses ([Appointment.status](https://hl7.org/fhir/R4/appointment-definitions.html#Appointment.status)). Its `start` may be missing only when it is `proposed`, `cancelled` or `waitlist` (invariant app-3). Its `participant` entries name the patient, the clinicians and the place, each by a reference to its own record, to a version of it, or to one kept inside the visit (`contained`), or by its kind (`actor.type`) and name alone. FHIR makes a reference's name (`display`) optional. What the patient is asked to do beforehand is its `patientInstruction`.
- The `Appointment` search parameter `date` is the visit's `start`, and `location` is a participant that is a `Location`. A `Location` holds the place's `address`, and names no patient.
- Home's next visit is the soonest booked visit from now on. It comes from `AppointmentProvider`, which wraps every signed-in page ([0011](0011-shared-data-across-pages.md)).

## Decision

1. **Upcoming** lists the visits that start now or later, soonest first, every page of them. **Past visits** lists the visits that started earlier, newest first, one page at a time with "Show more". Medplum splits them by `date`, at the moment the page asks. Visits entered in error show on neither, and a visit with no start, which no list can place in time, shows on neither, so neither tab sends the shared search for records with no date. Both tabs narrow to one source under "All sources"; they have no search box.
2. A visit's tag words its status as the clinic recorded it: "Scheduled" for `booked`, "Completed" for `fulfilled`, "Missed" for `noshow`, "Awaiting confirmation" for `pending`, "On the waitlist", "Checked in", "Arrived", "Canceled" and "Proposed".
3. A visit's title is its `description`, else the name of its service type, else of its appointment type, else "Visit". A participant's kind comes from its reference, from the record the visit keeps inside it, or else from its `actor.type`. Its clinicians are the participants that are a `Practitioner` or a `PractitionerRole`, other than one who declined the visit, each by the name on its reference, else by the name of a `Practitioner` kept inside the visit. Its address is that of each `Location` participant, kept inside the visit or read through `_include=Appointment:location` and found by its type and identifier, whatever version the visit names: the address in words, else the place's name, else the name on the reference. Neither the card nor the dialog repeats the clinic's name as the address.
4. **"Details & preparation"** opens the visit in a dialog with the patient, the visit, when, the provider, the clinic, the location and the preparation (`patientInstruction`), as in the prototype.
5. The tab and an opened visit are part of the page's address (`/appointments?tab=upcoming&visit=…`). A visit opens only from the open tab's list, and changing tab drops it from the address. Home's next visit has "View", which opens Upcoming with that visit open.
6. **The access policy grants `Location` with `read` only.** No patient can search places.
7. The page's two lists come from `AppointmentListProvider`, on the page's route. `AppointmentProvider` keeps only what Home reads.

## Consequences

- A visit moves from Upcoming to Past visits as it starts, the next time the page asks.
- A visit the clinic never marked as done reads under Past visits as it was recorded, such as "Scheduled", rather than a status the portal guesses.
- Home's next visit opens on the page, since Upcoming reads every page of upcoming visits. If it has started since Home read it, it is under Past visits, and nothing opens.
- A visit an address names that is not on the open tab, or not under the chosen source, opens nothing.
- A clinician the visit names by a reference with no name (`display`), to a record outside the visit, is not named on the card or in the dialog. Reading those clinicians, through `_include=Appointment:practitioner` and `read` on `Practitioner` in the access policy, is left for later.
- A place's address can be read by any patient who knows its identifier, which shows where a clinic is, not who visits it.
- Booking, which opens from this page's "Book appointment", is set out in [decision 0026](0026-booking-through-medplum-scheduling.md). Booking assistance ([#39](https://github.com/jalantechnologies/medplum-patient-portal/issues/39)) adds to this page later.

## Alternatives considered

- **Splitting the tabs by status, booked visits under Upcoming.** Not chosen: a booked visit whose time has passed would read as upcoming, and a canceled visit next week would read as past.
- **The address from the clinic's `Organization`.** Not chosen: a clinic may have several places, and the visit's own `Location` is where it takes place.
- **`search` on `Location`.** Not chosen: Medplum does not apply the patient limit to a `_has` condition, so a patient could list the places another patient visits ([0010](0010-patient-access-policy.md)).
- **The two lists in `AppointmentProvider`.** Not chosen: that provider outlives the page, and a list it held would show again on the next visit without asking Medplum.
