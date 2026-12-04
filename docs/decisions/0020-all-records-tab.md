# 0020. The All records tab

Status: Accepted
Date: 2026-12-02

## Context

- All records lists every kind of health record together, newest first with undated records last, and "Show more" keeps its order ([#78](https://github.com/jalantechnologies/medplum-patient-portal/issues/78), FR5 in the [product requirements](../product-requirements.md)).
- Each kind is a resource type of its own. Each is dated by its own search parameter (`recorded-date` for conditions, `date` for the others, reading a different element for each) and leaves out records entered in error through its own element ([FHIR R4 search parameters](https://hl7.org/fhir/R4/searchparameter-registry.html)). So one search across types (`_type`) can neither filter nor sort them together.
- Medplum's server sorts by a moment in UTC, so a date with no time counts from midnight UTC. Rows show dates on the patient's own calendar, where the same date starts some hours earlier or later.
- Each kind's tab already reads its records through its own provider, 100 at a time (`SEARCH_PAGE_SIZE`), the dated ones newest first and then the undated ones.

## Decision

1. **The merge happens in the browser, from each kind's own search.** All records reads nothing of its own: it opens every kind's search, with the same source, search and pages as the kind's own tab, and merges what they hold.
2. **One order.** Records are ordered by the date each one's row shows, newest first. A date with a time is that moment. A date with no time starts at midnight in the patient's own time zone, a month on its first day and a year on January 1, so an evening never shows above the day after it. Undated records, and dates the browser cannot read, come last. Ties follow the order of the tabs, then each kind's own order.
3. **A record shows only once nothing still unread can come before it**: when it comes no later than the next record of every kind that has more pages could. The server orders that next record in UTC, so its row can be dated as late as the last record read, or as the start, on the patient's own calendar, of that record's UTC day. The app reads the server's time with `toPeriod` from `@medplum/core`, the helper the server dates records with, passing a period with only a start: given a bare date, `toPeriod` also builds an end, and for a month shorter than 31 days that end is a day the month lacks, such as `2026-02-31`, on which Safari throws. A date the browser cannot read, such as `2025-02-29`, which Medplum stores as written since it checks the calendar only for some elements, is not passed to `toPeriod` at all, as Safari throws on it too; its row comes last, as rule 2 says. That next record is also never placed before the last record's own row. This matters for a date-time with no time zone, which FHIR does not allow but Medplum stores: the server sorts it as UTC, while its row reads it in the patient's own time zone. The newest record read of a kind is never held back for its own kind, so there is always a record to show and a "Show more" to press. So "Show more", which asks only the kinds that have more, only ever adds records after those already shown, except as Consequences say. A record already listed for the current source and search is never held back again, whatever a kind answers later.
4. **Loading and failures follow [0011](0011-shared-data-across-pages.md).** The records listed stay on screen while a kind is asked again (rule 1), and "Try again" asks again only for the kinds that failed (rule 6), so All records has no request of its own to retry. Beyond that, nothing is listed until every kind has answered or failed once for the current source and search, and a kind that cannot be read is named above the list, such as "Could not load Allergies.".
5. **A record is identified by its type and id**, such as `Condition/123`, since FHIR ids are unique only within a type.

## Consequences

- Opening Health records reads the first page of every kind: up to ten searches, where it read one kind before.
- The order is only as good as the match between each kind's order on the server and the date its row shows. With range search off, as on the local server, Medplum's server dates a record with `convertToSearchableDates` in `@medplum/core`: a period by its start, else by its end, and a measurement taken on a schedule not at all, so it comes after every dated one, here too. With the server's `rangeSearch` setting or the project's `range-search` feature on, the server dates a schedule by its earliest time ([`range-column.ts`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/fhir/range-column.ts)), and its row, which shows no date, would still come last here. Check which one a server uses before relying on either.
- A date-time with no time zone, which FHIR does not allow but Medplum stores, is sorted by the server as UTC and shown in the patient's own time zone. When one starts a later page, west of UTC it can list above records already shown.
- A period with only an end shows no date on its row, so it comes last here, though the server sorts it by that end. If one is the last record of a page, a later page can list a record above those already shown. Dating such a row by its end is a fix of its own.
- Records near the end of a page, dated within a few hours of midnight, can wait for the next "Show more", since a date with no time and a time sort differently there. In the rare case that a whole page of one kind falls within those hours, only its newest records show before "Show more", and a later one can come before them.
- A kind that answers only when the patient tries again can list records among those already shown. If it has more pages, so can its later ones, until they pass the oldest record listed before: hiding listed records until then would be worse.

## Alternatives considered

- **Reading every page of every kind, then sorting once.** Not chosen: nothing would show until the patient's whole history had been read.
- **Showing every record read so far, sorted.** Not chosen: a later page could put a record above those already shown.
- **One search across resource types.** Not chosen: it cannot carry each type's filters or sort the types together (Context).
- **A Bot that merges the kinds on the server.** Not chosen: it adds a request path and an access question for the same result.
