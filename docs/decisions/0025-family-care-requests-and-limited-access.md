# 0025. Family care requests and limited access

Status: Accepted
Date: 2026-12-08

## Context

Sources: Medplum's [access control decision guide](https://www.medplum.com/docs/decision-guides/access-control) (Patient and caregiver access), its [access policies](https://www.medplum.com/docs/access/access-policies) (Parameterized Policies, Caregiver Access, write constraints), [Identity, Memberships, and Sessions](https://www.medplum.com/docs/access/tenant-selector), [Bots](https://www.medplum.com/docs/bots) and [Run as User](https://www.medplum.com/docs/bots/bot-run-as-user), and its [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted on 2026-12-08; FHIR R4's [Consent](https://hl7.org/fhir/R4/consent.html).

- A patient who helps with a family member's care, such as a parent of a child, an adult child of an older parent, or a spouse or partner, needs to see whose records the account can open, on what basis and how far, and to ask for access to another record. Today only a project admin can add one ([0024](0024-one-account-several-patient-records.md)). FR13 in the [product requirements](../product-requirements.md) asks for this page ([#111](https://github.com/jalantechnologies/medplum-patient-portal/issues/111)).
- A dependent's record opens through an `access` entry on the account's membership that names the dependent as `patient` ([0024](0024-one-account-several-patient-records.md)). A patient's token cannot change its own membership.
- Medplum's guide says to grant a caregiver access only to "explicitly verified" `Patient` records, to enforce access with the policy rather than in the screens, and to remove a grant to end it. Grants add up: a narrower policy added beside a broader one takes nothing away. It does not say how a request is made or approved, and has no consent-based enforcement.
- Who may see a family member's record depends on legal authority, state law, the person's age and the kind of information. The portal cannot decide that; the clinic verifies identity and authority first.
- FHIR's `Consent` records "a healthcare consumer's choices or choices made on their behalf by a third party, which permits or denies identified recipient(s) or recipient role(s) to perform one or more actions". Its `provision` names one or more actors and their roles, the period, the kinds of record covered (`class`) and nested provisions, each of which can name more actors. Its `policy` names, by `uri`, the policies that apply. `status` includes `proposed`, `active`, `rejected` and `inactive`. Medplum enforces FHIR's rule that a `Consent` names a `policy` or a `policyRule`.
- A dependent's record opened through the account owner's own policy, as [0024](0024-one-account-several-patient-records.md) chose, shows the dependent's restricted and confidential records too, and any later widening of the owner's own policy would widen what each dependent's record shows.
- A `List` has no code or kind in the portal's data that tells the list of a patient's sources from any other list about them, such as a problem list.
- Bots run code on Medplum's server, but they are a paid feature on Medplum's hosted service and must be turned on by a super admin. A Bot run by a patient's resource runs as its own membership, or as the patient with `runAsUser`, which cannot change memberships.
- Medplum's app links each user's membership page to its `ProjectMembership` resource, which a project admin edits in the app, `access` included.

Checked against a local Medplum 5.2.18 server with synthetic people: Jordan, a parent with a sign-in; Milo, a child with full access; Rowan, a child with limited access, with a checkup and a visit labeled restricted; and Avery, unrelated. Jordan's policy was the portal's with the two `Consent` entries below.

| What Jordan's token does                                                | Result                                    |
| ----------------------------------------------------------------------- | ----------------------------------------- |
| Create a `proposed` `Consent` naming Jordan as actor                    | Created, with Jordan as `meta.author`     |
| Create an `active` `Consent` naming Jordan as actor                     | Forbidden                                 |
| Create a `proposed` `Consent` naming Avery or Milo as actor             | Forbidden                                 |
| Change its own `proposed` `Consent` to `active`                         | Forbidden                                 |
| Search `Consent`                                                        | Only Jordan's own                         |
| Read another actor's `Consent` by its identifier                        | Forbidden                                 |
| Search Rowan's appointments, under the limited policy                   | The checkup, not the restricted visit     |
| Search Rowan's conditions, under the limited policy                     | None, with no error                       |
| Search Milo's conditions, under the portal's policy                     | Milo's                                    |
| Search `Patient`, then again after Rowan's entry is removed             | Jordan, Milo and Rowan; then Jordan, Milo |
| Search Rowan's appointments after Rowan's entry is removed              | None                                      |
| `/auth/me`: the membership's `access` entries                           | Not returned                              |
| `/auth/me`: the combined policy, with each entry's `%patient` filled in | Returned                                  |

The request rule was checked again on 2026-12-08, with Eleanor Walsh from the example data, under the first rule (`%after.status = 'proposed'` alone) and under the rule in decision 2. Each request Medplum created was deleted after the check.

| What Eleanor's token creates, as a `proposed` `Consent`                 | First rule | Decision 2's rule |
| ----------------------------------------------------------------------- | ---------- | ----------------- |
| Eleanor as the only actor, about a person the request describes         | Created    | Created           |
| Eleanor and another patient as actors                                   | Created    | Forbidden         |
| About a `Patient` already in the project, instead of a contained person | Created    | Forbidden         |
| A nested provision naming another patient                               | Created    | Forbidden         |
| Status `active`                                                         | Forbidden  | Forbidden         |

Under the first rule, the other patient's own search finds a request naming them as a second actor, so a name the account chose would appear on their People & access page.

## Decision

1. **A request is a `Consent` the account creates with status `proposed`.** It names the account's own `Patient` as its actor, with the account owner's relationship to the person as the role, and the person, as the account owner describes them, as a contained `Patient` with a name and a date of birth. It has the `patient-privacy` scope, LOINC's `59284-0` "Patient Consent" as its category, and `OPTIN` from HL7's `ActCode` as its policy rule. The relationships come from HL7's `RoleCode`: `PRN` (parent) when the person is the account owner's child, `CHILD` when they are a parent, and `SIGOTHR` (significant other) for a spouse or partner. Another adult has no code that fits, so that role is the text "Another adult".
2. **The portal's policy lets a patient create and search only `Consent`s that name them as actor, and create only `proposed` requests about a person the request itself describes, with the patient as its only actor.** Its two new entries use `Consent?actor=%profile`, which stays the account owner in every entry, a dependent's included. The create entry has the write constraint `%after.status = 'proposed' and %after.provision.actor.count() = 1 and %after.provision.provision.exists().not() and %after.patient.reference.startsWith('#')`, a FHIRPath rule Medplum checks on every save: one actor, no nested provision that could name another, and a contained person rather than a `Patient` already in the project. So a request is seen only by the account that sent it and by staff. The patient cannot change or approve a request.
3. **Clinic staff approve a request in Medplum's app**, after checking identity and authority. They find or create the person's `Patient`, make the `Consent` `active` with that `Patient` as its `patient` in place of the contained one, record the basis of access as the title of `sourceAttachment`, such as "Parent of a minor" or "Healthcare power of attorney", the end of access, if any, as the end of `provision.period`, and the policy that applies as `policy[].uri`: the address of the family policy file or of the limited policy file in this repository. Then they add the `access` entry that opens the record to the account's membership, with that same policy. A request that is not approved becomes `rejected`. The README gives the steps.
4. **The `access` entry is what opens a record, and the `Consent` describes it.** To end access, staff remove the entry, and the record closes on the account's next request, and make the `Consent` `inactive`. Because the `Consent` names the policy, a Bot on a server where Bots are available can later create or remove the entry from the `Consent` alone, with no change to the portal.
5. **A family member's record opens through one of two family policies, never the account owner's own.** [`data/core/family-access-policy.json`](../../data/core/family-access-policy.json) gives full access: every record type the portal's policy grants, each without the records labeled restricted (`R` in HL7's `Confidentiality`), and none of the `Consent` entries, which the account's own entry already holds. [`data/core/limited-family-access-policy.json`](../../data/core/limited-family-access-policy.json) gives limited access: the person's `Patient`, their appointments and the lists about them, each without those labeled restricted, and the clinics and places those name, so the appointments can name where they come from. A record type the policy does not cover returns nothing for that record, not an error. This replaces [0024](0024-one-account-several-patient-records.md)'s choice of the account owner's own policy for a dependent, so a later change to the owner's policy no longer changes what a dependent's record shows. The example data gives Theo Walsh the family policy.
6. **The limited policy shares every list about the person, not only their list of sources.** Nothing in the data marks which list is the list of sources, so the entry cannot be narrowed to it. The portal reads only that list; a clinic that keeps other lists about a person, such as a problem list, and wants them kept from limited access labels them restricted.
7. **People & access lists the records the switcher lists**, from the same search, other than the account's own, each with the `active` `Consent` that names it, matched by the `Patient`'s identifier whether the reference carries a version or the server's full address. When several do, it takes the one changed last, by `meta.lastUpdated`, because staff approve by editing the request, which keeps the day it was sent. It reads full or limited access, and what each covers, from the one policy the `Consent` names. A record with no `Consent`, or with a `Consent` that names no known policy or both, shows as "Access not recorded by the clinic", never as full access, because it opens but the portal cannot say how far. Requests still `proposed` show as waiting for the clinic's review, with the name the account gave; requests the clinic `rejected` show as not approved, with a word to contact the clinic. The portal reads whose record each `Consent` names, the basis, the policy and the end of access; it decides nothing from them.
8. **A record opened with limited access, or with access the clinic has not recorded, says so on every page**, so that an empty page is not read as an empty record: what limited access covers, or that the clinic has not recorded what the access covers.

This record extends [0010](0010-patient-access-policy.md) and supersedes [0024](0024-one-account-several-patient-records.md) on which policy opens a dependent's record: the portal's policy now grants `create` and `search` on `Consent`, and a membership names a dependent through the family policy or the limited policy.

## Consequences

- A patient can ask for access to anyone's record, but nothing opens until staff add an entry. A request that names a stranger is caught by the clinic's identity check, not by the portal.
- Staff do two things to approve: change the `Consent` and add the entry. If they do only the first, the record does not open; if only the second, it opens as "Access not recorded by the clinic", with a notice on every page. The README lists both steps together. A Bot can join them later, reading the policy from the `Consent`.
- Access does not end by itself on its end date. Once the date passes, the page says the access is due for review, and the record still opens until staff remove the entry. FR13's "access ends at once" holds when the entry is removed, not when the date passes; ending it on the date needs a scheduled Bot that removes entries past their end date, which is not built here.
- A parent with full access no longer sees a child's records the clinic labels restricted. A clinic that means a parent to see one leaves it unlabeled.
- The portal now writes. Medplum records the account owner as each request's author.
- Projects update their copy of the portal's policy, and create the family policy and the limited policy, before deploying this portal, and move each dependent's entry to the family policy. The example data command moves Theo's.
- Helping with booking only, through caregivers who have their own sign-in, is not decided here.

## Alternatives considered

- **A `Task` for the request.** The usual FHIR resource for asking someone to do something. Not chosen: the approved access would still need a record of its basis, period and coverage, which is what a `Consent` holds, so staff would keep two resources for one request.
- **A Bot that adds the `access` entry when staff approve the `Consent`.** One step for staff, and access could end on its date. Not chosen for now: Bots are paid on Medplum's hosted service, and the Bot would need its own membership with the right to change memberships, which is a larger grant than the staff who approve already hold.
- **A `RelatedPerson` sign-in for each family member, Medplum's caregiver model.** Not chosen, as in [0024](0024-one-account-several-patient-records.md): each membership is its own sign-in session.
- **Coverage read from the combined policy in `/auth/me`.** It is the policy Medplum enforces. Not chosen: it holds search criteria, not words a patient reads, so the portal would have to parse them, and staff still need to record the basis and the end of access somewhere.
- **Limited access by filtering in the portal.** Ruled out by Medplum's rules and `AGENTS.md`.
- **One policy that excludes restricted records for everyone.** Not chosen: an account owner sees their whole record.
- **Full or limited read from the kinds of record in `provision.class`.** The first version of this record. Not chosen: nothing tied those kinds to the entry Medplum enforces, so the page and the access could disagree, and a Bot could not tell which entry to create.
- **The account owner's own policy for a dependent with full access**, as [0024](0024-one-account-several-patient-records.md) chose. Not chosen: it shows a child's restricted records to a parent, and ties what a dependent's record shows to every later change of the owner's own policy.
