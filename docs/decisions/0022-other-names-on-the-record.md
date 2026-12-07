# 0022. Other names on the patient's record

Status: Accepted
Date: 2026-12-07

## Context

- A clinic that knew a patient under an earlier name, such as a maiden name, may still list it on their record. Since [#59](https://github.com/jalantechnologies/medplum-patient-portal/issues/59), the portal names the patient only by the name they use today, so the patient cannot see the other names on their record ([#71](https://github.com/jalantechnologies/medplum-patient-portal/issues/71), FR4 in the [product requirements](../product-requirements.md)).
- A former name can be painful to see: after a divorce, a bereavement or a gender transition.
- FHIR R4 marks each of a patient's names with a [`HumanName.use`](https://hl7.org/fhir/R4/valueset-name-use.html): `usual`, `official`, `temp`, `nickname`, `anonymous`, `old` ("no longer in use, or was never correct, but retained for records") or `maiden` ("used prior to changing name because of marriage"). A name may also carry a `period`, when it was in use.
- The portal already holds every name on the patient's record: the `Patient` that Medplum returns as the signed-in profile.

## Decision

1. **Health profile lists the other names under About you, in a section closed until the patient opens it**, titled "Other names on your record" and explained by "Some of your clinics recorded you under these names." A patient whose record has no such name sees no section.
2. **Only names marked `maiden` or `old` are listed**, each with its kind ("Maiden name" or "Former name") and, when the record gives them, the years it was used, on the patient's own calendar. The same name recorded twice is listed once. A copy with no years is left out when another copy of the same name and kind gives them, since it says nothing the dated copy does not; copies with different years are each listed. A name with no words is left out.
3. **No other place in the portal shows these names.** Every other page names the patient as [#59](https://github.com/jalantechnologies/medplum-patient-portal/issues/59) chose: the official name, else the usual one, else the first name not marked `maiden` or `old`.
4. **The names come from the profile the portal already has.** No new request is made, and nothing is stored or sent.

## Consequences

- A name's `use` alone decides whether it is listed; its `period` only adds the years. A name whose period has ended but is not marked `maiden` or `old` is not listed here.
- The choice of the current name in decision 3 does not read a name's `period` either, so an `official` name whose period has ended is still chosen. That is already the case on `main`, and is left to its own change; whether such a name then also belongs under "Other names on your record" is decided there.
- Which clinic recorded each name, correcting or removing a name, and finding records by a former name are left out, as the issue sets out.

## Alternatives considered

- **Showing the names openly under About you.** Not chosen: a former name can be painful to see, so the patient chooses to open the section.
- **Listing every name that is not the current one.** Not chosen: a nickname, or a temporary name such as "Patient Unknown" while a clinic waited to identify someone, is not a name the patient was known by.
- **Calling an `old` name "Old name", FHIR's own word.** Not chosen: "Former name" is how a patient talks about it. "Maiden name" keeps FHIR's word, which is also everyday English.
- **Showing the names wherever the patient's name appears.** Not chosen: the portal names the patient by the name they use today everywhere else, as [#59](https://github.com/jalantechnologies/medplum-patient-portal/issues/59) set out.
