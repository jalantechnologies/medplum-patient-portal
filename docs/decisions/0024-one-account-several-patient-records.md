# 0024. One account, several patient records

Status: Accepted
Date: 2026-12-08

## Context

Sources: Medplum's [Identity, Memberships, and Sessions](https://www.medplum.com/docs/access/tenant-selector) (approach 2, "One account, access across practices"), its [access policies](https://www.medplum.com/docs/access/access-policies) (Parameterized Policies, Caregiver Access) and its [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted on 2026-12-08, and Medplum's server at [v5.2.18](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/fhir/accesspolicy.ts).

- A parent manages a child's care, and the child has no sign-in of their own. FR13 in the [product requirements](../product-requirements.md) asks for one account that opens the records it may open, moved between by a patient switcher in the header, such as "Eleanor Walsh · My record" ([#39](https://github.com/jalantechnologies/medplum-patient-portal/issues/39)).
- A Medplum `User`, the sign-in, has project memberships. Each membership has one profile and its access policies: `accessPolicy`, plus each entry of `access`, which names a policy and may give it parameters. Medplum combines them and grants what any of them grants.
- In each entry, Medplum replaces `%patient` with the entry's `patient` parameter, or with the membership's own profile when there is none (`buildAccessPolicyResources` in [`fhir/accesspolicy.ts`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/fhir/accesspolicy.ts)). The portal's policy limits every patient record type by `%patient` ([0010](0010-patient-access-policy.md)), so one more `access` entry that names the child as `patient` grants the same access to the child's records.
- Medplum's guide names two ways for one sign-in to reach several patients. Approach 1 gives the user one membership per patient, each its own sign-in session, switched by signing in again. Approach 2 keeps one membership and adds "separate parameterized policy entries for explicitly verified Patient records, as in Caregiver Access"; `getProfile()` stays the account's own patient, and the application uses the patient it shows for each request. It places the shown patient in the application: in the address, in state kept for the session, or in a `UserConfiguration`, and says to clear what was loaded when switching.
- The portal signs in with `resourceType: "Patient"` and does not support choosing between several memberships ([0007](0007-authentication.md)).

Checked against a local Medplum 5.2.18 server with synthetic people: Jordan, a parent with a sign-in; Milo, Jordan's child, with no sign-in; and Avery, unrelated. Each had one condition. Jordan's membership kept the portal's policy as `accessPolicy`, with a `Patient` entry `Patient?_id=%patient.id`.

| What Jordan's token does                                 | Before the grant | With an `access` entry for Milo | After that entry is removed |
| -------------------------------------------------------- | ---------------- | ------------------------------- | --------------------------- |
| Search conditions                                        | Jordan's         | Jordan's and Milo's             | Jordan's                    |
| Search `Patient` with no filter                          | Jordan           | Milo and Jordan                 | Jordan                      |
| `getProfile()`                                           | Jordan           | Jordan                          | Jordan                      |
| Read Milo's or Avery's `Patient` by its identifier       | Forbidden        | Forbidden                       | Forbidden                   |
| Search `Patient` by a type the policy does not grant     | Forbidden        | Forbidden                       | Forbidden                   |
| Change its own project membership, or create a `Patient` | Forbidden        | Forbidden                       | Forbidden                   |

- The grant and its removal took effect on Jordan's next request, with the same token.
- The grant worked both with the policy as `accessPolicy` plus one `access` entry for Milo, and with two `access` entries.
- With `search` alone on the `Patient` entry, the plain search still returned Milo and Jordan; `read` is not needed for it.
- A `_has` search on `Patient` through a type the policy grants, such as conditions, finds only patients the token may already search.

## Decision

1. **One account, one membership, one profile.** The account owner signs in to their own patient membership, as today. A dependent's record is opened through one more `access` entry on that membership: the portal's patient policy, with a parameter `patient` that names the dependent's `Patient`. This is Medplum's approach 2. A dependent needs no sign-in.
2. **The policy grants `search` on `Patient`, limited by `Patient?_id=%patient.id`**, the criteria of Medplum's caregiver policy. Through the owner's own entry it matches their own `Patient`, and through each dependent's entry that dependent's. It grants `search` only, not `read`, since the portal only searches ([0010](0010-patient-access-policy.md)).
3. **The switcher lists the records a plain `Patient` search returns**, which are exactly the records the account may open. The account's own record comes first, as "Eleanor Walsh · My record", then each dependent by name, in alphabetical order, as "Theo Walsh · Record you manage". A record with no name is listed as "Unnamed patient". As in the prototype, the header always shows the switcher, even when the account can open only its own record, so it always names the record shown. While the list is asked for, it shows the account's own record as loading, so the header keeps its size.
4. **The record being viewed is kept in the app's memory, for as long as the page is open.** It starts at the account's own record, is chosen only from the switcher's list, and lasts while the account moves between pages. A reload, a new tab or a new sign-in opens the account's own record again. It is not put in the address, in the browser's storage or in a `UserConfiguration`. What the account chooses on a record and the address keeps, a search, a source, a visit or a plan, belongs to that record: switching removes it from the address, and each history entry notes, outside the address, the record its choices were made on, so Back, Forward or a reload that lands on another record drops them before any page asks Medplum with them. Choices that note no record, such as a link from Home to a visit, apply to the record being viewed.
5. **Every page shows the record being viewed.** Each page asks Medplum for that patient's records, and the line above each page title names whose record it is: "Your record · Eleanor Walsh", or "Record you manage · Theo Walsh". The account summary and the greeting on Home keep naming the account owner, who is the person signed in. Text on a page that speaks of the record's patient says "your" on the account's own record and "their" on a dependent's, such as "A missing medicine record does not confirm that they take no medicines.", and Home's "Your health profile" becomes "Health profile". This includes the line every list shows when a source or search finds nothing, "This does not establish that they have no relevant history". The wording is chosen in one place, the hook `useRecordOwner`, which every page reads.
6. **Switching drops what was loaded for the other record.** Every provider of records starts again empty for the newly chosen patient, so the last answer kept on screen while asking again ([0011](0011-shared-data-across-pages.md)) never shows one patient's records under another's name.
7. **Only a trusted step grants or removes a dependent.** A patient's token cannot change its own membership or create a `Patient`. In development and the demo, `npm run load:example` grants Eleanor her synthetic dependent with its administrator client.

This record extends [0010](0010-patient-access-policy.md): the portal's policy now grants `Patient`, and a membership may carry `access` entries that name a dependent.

## Consequences

- A patient's token can search its own `Patient` and each dependent's, and nothing more about any other patient. Every record type the policy grants reaches each dependent's records in the same way as the owner's own, and no further: a dependent's medicines, clinics and places are read as the owner's are.
- Removing a dependent's `access` entry cuts off that record on the account's next request. A page already open keeps what it loaded until it asks again, and the switcher keeps listing the record until the page is reloaded or the account signs in again.
- The portal now searches `Patient` each time a patient opens it, and Medplum refuses that search under the policy from before this record, so every patient would see "Could not load the records you can open." in the header. A project's policy is updated before the portal that needs it is deployed.
- 0010's step for patients invited earlier, which removes every entry under "Access", would also remove each dependent's entry. The README says to keep the entries that name a `patient`.
- Medplum records the account owner as the author of anything written with this token. The portal writes nothing today; a page that writes for a dependent will have to name the dependent as its subject itself.
- Who may add a child's record, at what age that ends, and caregivers who help only with booking are not decided here; they need their own decisions before a page lets a patient grant access.

## Alternatives considered

- **A second membership with a `RelatedPerson` profile, Medplum's caregiver model.** Medplum's invite fills in the `patient` parameter by itself. Not chosen: each membership is its own sign-in session, so switching records means signing in again (approach 1), the portal supports one patient membership per sign-in ([0007](0007-authentication.md)), and that membership's profile would be the caregiver, not the child.
- **A sign-in for the child that the parent uses.** Not chosen: the parent would hold a second password, and the child's account would act as the child.
- **`Patient.link` or a `Group` to tie the records together.** Not chosen: they describe the records, not who may open them. Medplum enforces access through the membership's policies only.
- **Filtering in the app.** Ruled out by Medplum's rules and `AGENTS.md`: the token would still reach every record.
- **`read` on `Patient` as well as `search`.** Not chosen: the switcher only searches, and a reviewer sees every interaction the policy grants ([0010](0010-patient-access-policy.md)).
- **The record being viewed in the address.** Lets a link open a dependent's record directly. Not chosen: every link and bookmark would carry a patient's identifier, and the issue asks that the account start at its own record.
- **The record being viewed in the browser's session storage**, so that a reload keeps it. Not chosen: after a reload the stored identifier means nothing until the list of records answers, so pages would either show the account's own records and then switch, or wait on that list; and an identifier left in storage would have to be tied to the account and cleared at sign-out so the next person on the device does not open it. A reload that opens the account's own record is plain to see, from the switcher and the line above each title.
- **The record being viewed in a `UserConfiguration`.** Kept across devices. Not chosen: a patient's token cannot write one, and the account starts at its own record at every sign-in.
