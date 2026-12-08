import {
  allOk,
  badRequest,
  crawlTypedValue,
  created,
  formatObservationValue,
  getIdentifier,
  getStatus,
  indexSearchParameterBundle,
  isResource,
  matchesSearchRequest,
  parseSearchRequest,
  toTypedValue,
  validateResource,
} from "@medplum/core";
import { readJson } from "@medplum/definitions";
import type {
  Appointment,
  Bundle,
  BundleEntry,
  CarePlan,
  CareTeam,
  Condition,
  Immunization,
  List,
  Location,
  MedicationRequest,
  Observation,
  OperationOutcome,
  Organization,
  Patient,
  Practitioner,
  Procedure,
  Resource,
  SearchParameter,
} from "@medplum/fhirtypes";
import { beforeAll, describe, expect, it } from "vitest";

import {
  APPOINTMENT_STATUS,
  BUNDLE_REQUEST_METHOD,
  BUNDLE_TYPE,
  CARE_PLAN_STATUS,
  CARE_TEAM_STATUS,
  CONDITION_CLINICAL_STATUS,
  CONTACT_POINT_SYSTEM,
  IDENTIFIER_SYSTEM,
  IMMUNIZATION_STATUS,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  OBSERVATION_STATUS,
  PROCEDURE_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../src/apps/frontend/constants/fhir.ts";
import {
  assertEveryEntrySucceeded,
  findPatient,
  indexFhirDefinitions,
  isDate,
  moveDatesToDay,
  parseExampleBundle,
  readContactEmail,
  readDependentBundles,
  readExampleBundles,
  readPatientEmail,
  readPatientName,
} from "./example-data.ts";

const LOAD_DAY = Temporal.PlainDate.from("2026-11-17");
const SUMMER_LOAD_DAY = Temporal.PlainDate.from("2027-07-01");
const DAYS_TO_LOAD_DAY = 19;
const DATES_IN_EXAMPLE = 37;
const FIRST_DAY_OF_VISITS_TO_COME = 5;
const LAST_DAY_OF_VISITS_TO_COME = 14;
const SHARED_RESOURCE_TYPES: string[] = [
  RESOURCE_TYPE.ORGANIZATION,
  RESOURCE_TYPE.PRACTITIONER,
  RESOURCE_TYPE.LOCATION,
];
const SYNTHETIC_EMAIL_DOMAIN = "@example.com";
const SUMMARY_SEPARATOR = " · ";
const DAY_LENGTH = "YYYY-MM-DD".length;
const CLOCK_TIME_LENGTH = "YYYY-MM-DDThh:mm:ss".length;
const NOT_RECORDED_EXTENSION = {
  extension: [
    {
      url: "http://example.org/not-recorded",
      valueString: "Not recorded",
    },
  ],
};

const exampleFiles = await readExampleBundles();
const exampleBundles = exampleFiles.map(({ bundle }) => bundle);
const dependentFiles = await readDependentBundles();
const dependentBundles = dependentFiles.map(({ bundle }) => bundle);
const everyBundle = [...exampleBundles, ...dependentBundles];

const formatPatientName = (bundle: Bundle): string => {
  const { firstName, lastName } = readPatientName(bundle);
  return `${firstName} ${lastName}`;
};

const findExampleBundle = (patientName: string): Bundle => {
  const bundle = exampleBundles.find(
    (candidate) => formatPatientName(candidate) === patientName,
  );
  if (!bundle) {
    throw new Error(`No example bundle holds ${patientName}.`);
  }
  return bundle;
};

const listResources = (bundle: Bundle): Resource[] =>
  (bundle.entry ?? []).flatMap(({ resource }) => resource ?? []);

const exampleBundle = findExampleBundle("Eleanor Walsh");
const resources = listResources(exampleBundle);

const isSource = (resource: Resource): resource is Organization =>
  isResource<Organization>(resource, RESOURCE_TYPE.ORGANIZATION);

const listResourcesOfType = <TypedResource extends Resource>(
  bundle: Bundle,
  resourceType: TypedResource["resourceType"],
): TypedResource[] =>
  listResources(bundle).filter((resource): resource is TypedResource =>
    isResource<TypedResource>(resource, resourceType),
  );

const findByReference = (
  reference: string | undefined,
  bundle = exampleBundle,
) => bundle.entry?.find(({ fullUrl }) => fullUrl === reference)?.resource;

const findVisit = (description: string): Appointment =>
  resources.find(
    (resource) =>
      isResource<Appointment>(resource, RESOURCE_TYPE.APPOINTMENT) &&
      resource.description === description,
  ) as Appointment;

const nameVisitParticipants = ({ participant }: Appointment): string[] =>
  participant.map(({ actor }) => actor?.display ?? "");

const findVisitPlace = ({ participant }: Appointment) =>
  participant
    .map(({ actor }) => findByReference(actor?.reference))
    .find((resource) =>
      isResource<Location>(resource, RESOURCE_TYPE.LOCATION),
    ) as Location;

const listSourceAddresses = (bundle = exampleBundle): string[] =>
  listResources(bundle)
    .filter(isSource)
    .flatMap(({ identifier = [] }) =>
      identifier
        .filter(({ system }) => system === IDENTIFIER_SYSTEM.URI)
        .map(({ value }) => value ?? ""),
    );

const collectDates = (bundle: Bundle): string[] => {
  const dates: string[] = [];
  crawlTypedValue(
    toTypedValue(bundle),
    {
      visitProperty: (_parent, _key, _path, propertyValues) => {
        for (const propertyValue of propertyValues.flat()) {
          if (isDate(propertyValue)) {
            dates.push(String(propertyValue.value));
          }
        }
      },
    },
    { skipMissingProperties: true },
  );
  return dates;
};

const countDaysBetween = (earlier: string, later: string): number =>
  Temporal.PlainDate.from(earlier.slice(0, DAY_LENGTH)).until(
    Temporal.PlainDate.from(later.slice(0, DAY_LENGTH)),
  ).days;

const collectReferences = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(collectReferences);
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) =>
      key === "reference" && typeof child === "string"
        ? [child]
        : collectReferences(child),
    );
  }
  return [];
};

const bundleOf = (timestamp: string, resource: Resource): Bundle => ({
  resourceType: RESOURCE_TYPE.BUNDLE,
  type: BUNDLE_TYPE.TRANSACTION,
  timestamp,
  entry: [{ resource }],
});

const responseEntry = (
  outcome: OperationOutcome,
  resource?: Resource,
): BundleEntry => ({
  resource,
  response: { status: String(getStatus(outcome)), outcome },
});

const transactionResponse = (entries: BundleEntry[]): Bundle => ({
  resourceType: RESOURCE_TYPE.BUNDLE,
  type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
  entry: entries,
});

const copyWithPatientChanges = (changes: Partial<Patient>): Bundle => ({
  ...exampleBundle,
  entry: exampleBundle.entry?.map((entry) =>
    isResource<Patient>(entry.resource, RESOURCE_TYPE.PATIENT)
      ? { ...entry, resource: { ...entry.resource, ...changes } }
      : entry,
  ),
});

const withPatientName = (name: Patient["name"]): Bundle => ({
  ...exampleBundle,
  entry: exampleBundle.entry?.map((entry) =>
    isResource<Patient>(entry.resource, RESOURCE_TYPE.PATIENT)
      ? { ...entry, resource: { ...entry.resource, name } }
      : entry,
  ),
});

const nameSource = (bundle: Bundle, { meta }: Resource): string =>
  listResources(bundle)
    .filter(isSource)
    .find(
      (source) => getIdentifier(source, IDENTIFIER_SYSTEM.URI) === meta?.source,
    )?.name ?? "";

const joinSummary = (...parts: (string | undefined)[]): string =>
  parts.join(SUMMARY_SEPARATOR);

const listPlans = (bundle: Bundle, status: CarePlan["status"]): string[] =>
  listResourcesOfType<CarePlan>(bundle, RESOURCE_TYPE.CARE_PLAN)
    .filter((carePlan) => carePlan.status === status)
    .map((carePlan) =>
      joinSummary(carePlan.title, nameSource(bundle, carePlan)),
    );

const listVisits = (
  bundle: Bundle,
  status: Appointment["status"],
): Appointment[] =>
  listResourcesOfType<Appointment>(bundle, RESOURCE_TYPE.APPOINTMENT).filter(
    (visit) => visit.status === status,
  );

const listConditions = (bundle: Bundle): string[] =>
  listResourcesOfType<Condition>(bundle, RESOURCE_TYPE.CONDITION).map(
    (condition) =>
      joinSummary(
        condition.code?.text,
        condition.clinicalStatus?.coding?.[0].code,
        nameSource(bundle, condition),
      ),
  );

const listPrescriptions = (bundle: Bundle): string[] =>
  listResourcesOfType<MedicationRequest>(
    bundle,
    RESOURCE_TYPE.MEDICATION_REQUEST,
  ).map((prescription) =>
    joinSummary(
      prescription.medicationCodeableConcept?.text,
      prescription.status,
      nameSource(bundle, prescription),
    ),
  );

const listMeasurements = (bundle: Bundle): string[] =>
  listResourcesOfType<Observation>(bundle, RESOURCE_TYPE.OBSERVATION).map(
    (observation) =>
      joinSummary(
        observation.code.text,
        formatObservationValue(observation),
        nameSource(bundle, observation),
      ),
  );

const listCareTeamMembers = (bundle: Bundle): string[] =>
  listResourcesOfType<CareTeam>(bundle, RESOURCE_TYPE.CARE_TEAM).flatMap(
    (careTeam) =>
      (careTeam.participant ?? [])
        .filter(({ member }) =>
          isResource<Practitioner>(
            findByReference(member?.reference, bundle),
            RESOURCE_TYPE.PRACTITIONER,
          ),
        )
        .map(({ member, role = [] }) =>
          joinSummary(
            member?.display,
            role.map(({ text }) => text).join(),
            nameSource(bundle, careTeam),
          ),
        ),
  );

const summarizeJourney = (bundle: Bundle) => ({
  sources: listResources(bundle)
    .filter(isSource)
    .map(({ name }) => name),
  currentPlans: listPlans(bundle, CARE_PLAN_STATUS.ACTIVE),
  pastPlans: listPlans(bundle, CARE_PLAN_STATUS.COMPLETED),
  conditions: listConditions(bundle),
  prescriptions: listPrescriptions(bundle),
  measurements: listMeasurements(bundle),
  visitsToCome: listVisits(bundle, APPOINTMENT_STATUS.BOOKED).map((visit) =>
    joinSummary(visit.description, nameSource(bundle, visit), visit.start),
  ),
  pastVisits: listVisits(bundle, APPOINTMENT_STATUS.FULFILLED).map((visit) =>
    joinSummary(visit.description, nameSource(bundle, visit)),
  ),
  careTeam: listCareTeamMembers(bundle),
});

const listOwnRecordEntries = (bundle: Bundle): BundleEntry[] =>
  (bundle.entry ?? []).filter(
    ({ resource }) =>
      resource && !SHARED_RESOURCE_TYPES.includes(resource.resourceType),
  );

const listSharedEntries = (bundle: Bundle): BundleEntry[] =>
  (bundle.entry ?? []).filter(
    ({ resource }) =>
      resource && SHARED_RESOURCE_TYPES.includes(resource.resourceType),
  );

beforeAll(() => {
  indexFhirDefinitions();
  indexSearchParameterBundle(
    readJson("fhir/r4/search-parameters.json") as Bundle<SearchParameter>,
  );
});

describe("Eleanor Walsh's example data", () => {
  it("should name the prototype's four sources, each by its address", () => {
    expect(listSourceAddresses()).toEqual([
      "https://fhir.oak-dermatology.example",
      "https://fhir.harbor-laboratory.example",
      "https://fhir.maple-dental.example",
      "https://fhir.pine-family-clinic.example",
    ]);
  });

  it("records the skin biopsy as the prototype shows it: from Oak Dermatology, on March 12, 2024, completed, and performed by Dr. Mira Chen for Oak Dermatology", () => {
    const skinBiopsy = resources.find((resource) =>
      isResource<Procedure>(resource, RESOURCE_TYPE.PROCEDURE),
    ) as Procedure;

    expect(skinBiopsy.code?.text).toBe("Skin biopsy");
    expect(skinBiopsy.meta?.source).toBe(
      "https://fhir.oak-dermatology.example",
    );
    expect(skinBiopsy.performedDateTime).toBe("2024-03-12");
    expect(skinBiopsy.status).toBe(PROCEDURE_STATUS.COMPLETED);
    expect(skinBiopsy.performer).toHaveLength(1);
    const [{ actor, onBehalfOf }] = skinBiopsy.performer ?? [];
    expect(actor.display).toBe("Dr. Mira Chen");
    expect(findByReference(actor.reference)).toMatchObject({
      name: [{ prefix: ["Dr."], given: ["Mira"], family: "Chen" }],
    });
    expect(findByReference(onBehalfOf?.reference)).toMatchObject({
      name: "Oak Dermatology",
    });
  });

  it("records the influenza vaccine as the prototype shows it: from Pine Family Clinic, on October 6, 2025, completed, given by the immunization service, with its note", () => {
    const influenzaVaccine = resources.find((resource) =>
      isResource<Immunization>(resource, RESOURCE_TYPE.IMMUNIZATION),
    ) as Immunization;

    expect(influenzaVaccine.vaccineCode.text).toBe("Influenza vaccine");
    expect(influenzaVaccine.meta?.source).toBe(
      "https://fhir.pine-family-clinic.example",
    );
    expect(influenzaVaccine.occurrenceDateTime).toBe("2025-10-06");
    expect(influenzaVaccine.status).toBe(IMMUNIZATION_STATUS.COMPLETED);
    expect(influenzaVaccine.isSubpotent).toBeUndefined();
    expect(influenzaVaccine.performer).toEqual([
      { actor: { display: "Immunization service" } },
    ]);
    expect(influenzaVaccine.note).toEqual([
      { text: "One historical influenza dose is recorded." },
    ]);
  });

  it("records the care review as the prototype shows it: from Oak Dermatology, on November 3, 2026 at 10:30 AM Central, scheduled, with Dr. Mira Chen at 120 Example Lane, Austin, TX, and with its preparation", () => {
    const careReview = findVisit("Care review");

    expect(careReview.meta?.source).toBe(
      "https://fhir.oak-dermatology.example",
    );
    expect(careReview.start).toBe("2026-11-03T10:30:00-06:00");
    expect(careReview.status).toBe(APPOINTMENT_STATUS.BOOKED);
    expect(nameVisitParticipants(careReview)).toEqual([
      "Eleanor Walsh",
      "Dr. Mira Chen",
      "Oak Dermatology",
    ]);
    expect(findVisitPlace(careReview).address).toEqual({
      line: ["120 Example Lane"],
      city: "Austin",
      state: "TX",
    });
    expect(careReview.patientInstruction).toBe(
      "Bring your medication list, insurance information, and questions.",
    );
  });

  it("records the prototype's two past visits, each completed at its source's place: the eczema visit with Dr. Mira Chen and the dental checkup with Dr. Lena Park", () => {
    const eczemaVisit = findVisit("Eczema visit");
    const dentalCheckup = findVisit("Dental checkup");

    expect(eczemaVisit.start).toBe("2026-10-20T09:00:00-05:00");
    expect(dentalCheckup.start).toBe("2025-04-08T14:00:00-05:00");
    for (const visit of [eczemaVisit, dentalCheckup]) {
      expect(visit.status).toBe(APPOINTMENT_STATUS.FULFILLED);
      expect(findVisitPlace(visit).meta?.source).toBe(visit.meta?.source);
    }
    expect(nameVisitParticipants(eczemaVisit)).toEqual([
      "Eleanor Walsh",
      "Dr. Mira Chen",
      "Oak Dermatology",
    ]);
    expect(nameVisitParticipants(dentalCheckup)).toEqual([
      "Eleanor Walsh",
      "Dr. Lena Park",
      "Maple Dental",
    ]);
  });

  it("records the prototype's care team, each on an active team of their clinic: Dr. Mira Chen at Oak Dermatology as Dermatologist and Dr. Lena Park at Maple Dental as Dentist", () => {
    const careTeams = resources.filter((resource) =>
      isResource<CareTeam>(resource, RESOURCE_TYPE.CARE_TEAM),
    );
    const clinicians = careTeams.flatMap(({ meta, participant = [], status }) =>
      participant
        .filter(({ member }) => member?.display?.startsWith("Dr."))
        .map(({ member, role = [] }) => ({
          name: member?.display,
          role: role.map(({ text }) => text),
          source: meta?.source,
          status,
        })),
    );

    expect(clinicians).toEqual([
      {
        name: "Dr. Mira Chen",
        role: ["Dermatologist"],
        source: "https://fhir.oak-dermatology.example",
        status: CARE_TEAM_STATUS.ACTIVE,
      },
      {
        name: "Dr. Lena Park",
        role: ["Dentist"],
        source: "https://fhir.maple-dental.example",
        status: CARE_TEAM_STATUS.ACTIVE,
      },
    ]);
  });
});

describe.each(everyBundle.map((bundle) => [formatPatientName(bundle), bundle]))(
  "%s's example data",
  (_patientName, bundle) => {
    const bundleResources = listResources(bundle);

    it("should be a transaction, the bundle type whose entries FHIR lets refer to each other", () => {
      expect(bundle.type).toBe(BUNDLE_TYPE.TRANSACTION);
    });

    it("should start from the prototype's demo day, as every other patient's does, so one load moves them all alike", () => {
      expect(bundle.timestamp).toBe(exampleBundle.timestamp);
    });

    it("should give each source a place with its street address in Austin, run by that source", () => {
      const places = listResourcesOfType<Location>(
        bundle,
        RESOURCE_TYPE.LOCATION,
      );

      expect(places.map(({ meta }) => meta?.source)).toEqual(
        listSourceAddresses(bundle),
      );
      for (const place of places) {
        expect(place.address?.line).toHaveLength(1);
        expect(place.address).toMatchObject({ city: "Austin", state: "TX" });
        expect(
          findByReference(place.managingOrganization?.reference, bundle),
        ).toEqual(expect.objectContaining({ name: place.name }));
      }
    });

    it("should give every record the address of the source it came from and its identifier there", () => {
      const addresses = listSourceAddresses(bundle);
      const records = bundleResources.filter(
        (resource) =>
          !isSource(resource) &&
          !isResource<Patient>(resource, RESOURCE_TYPE.PATIENT) &&
          !isResource<List>(resource, RESOURCE_TYPE.LIST),
      );

      for (const record of records) {
        const source = record.meta?.source ?? "";
        expect(addresses).toContain(source);
        expect(
          getIdentifier(record, `${source}/${record.resourceType}`),
        ).toBeDefined();
      }
    });

    it("should keep each source's own number for the patient on their one patient record", () => {
      const patients = listResourcesOfType<Patient>(
        bundle,
        RESOURCE_TYPE.PATIENT,
      );

      expect(patients).toHaveLength(1);
      expect(
        (patients[0].identifier ?? []).map(({ system }) => system),
      ).toEqual(
        listSourceAddresses(bundle).map(
          (address) => `${address}/${RESOURCE_TYPE.PATIENT}`,
        ),
      );
    });

    it("should list the patient's sources on a list of their own, which the portal reads to name each record's source", () => {
      const patientEntry = (bundle.entry ?? []).find(({ resource }) =>
        isResource<Patient>(resource, RESOURCE_TYPE.PATIENT),
      );
      const sourceEntries = (bundle.entry ?? []).filter(({ resource }) =>
        isResource<Organization>(resource, RESOURCE_TYPE.ORGANIZATION),
      );
      const lists = listResourcesOfType<List>(bundle, RESOURCE_TYPE.LIST);

      expect(lists).toHaveLength(1);
      expect(lists[0].subject?.reference).toBe(patientEntry?.fullUrl);
      expect(lists[0].entry?.map(({ item }) => item.reference)).toEqual(
        sourceEntries.map(({ fullUrl }) => fullUrl),
      );
    });

    it("should load every resource by an identifier that matches it alone, so loading again updates it in place", () => {
      for (const { request, resource } of bundle.entry ?? []) {
        const searchRequest = parseSearchRequest(request?.url ?? "");

        expect(request?.method).toBe(BUNDLE_REQUEST_METHOD.PUT);
        expect(searchRequest.filters?.map(({ code }) => code)).toEqual([
          SEARCH_PARAMETER.IDENTIFIER,
        ]);
        expect(
          bundleResources.filter((candidate) =>
            matchesSearchRequest(candidate, searchRequest),
          ),
        ).toEqual([resource]);
      }
    });

    it("should set every visit to come 5 to 14 days after the demo day, so it stays ahead of the patient for days after a load", () => {
      for (const visit of listVisits(bundle, APPOINTMENT_STATUS.BOOKED)) {
        const daysAhead = countDaysBetween(
          bundle.timestamp ?? "",
          visit.start ?? "",
        );
        expect(daysAhead).toBeGreaterThanOrEqual(FIRST_DAY_OF_VISITS_TO_COME);
        expect(daysAhead).toBeLessThanOrEqual(LAST_DAY_OF_VISITS_TO_COME);
      }
    });

    it("should refer only to resources in the same bundle", () => {
      const fullUrls = (bundle.entry ?? []).map(({ fullUrl }) => fullUrl);

      for (const reference of collectReferences(bundle.entry)) {
        expect(fullUrls).toContain(reference);
      }
    });

    it("should hold only valid FHIR resources", () => {
      for (const resource of bundleResources) {
        expect(() => validateResource(resource)).not.toThrow();
      }
    });

    it("should write every date so that a load can move it", () => {
      expect(() => moveDatesToDay(bundle, LOAD_DAY)).not.toThrow();
    });
  },
);

describe("every example patient", () => {
  it("should have an email at example.com, where no one receives the mail Medplum sends their account", () => {
    for (const bundle of exampleBundles) {
      expect(readPatientEmail(bundle).endsWith(SYNTHETIC_EMAIL_DOMAIN)).toBe(
        true,
      );
    }
  });

  it("should have an email of their own, since each email signs in to one account", () => {
    const emails = exampleBundles.map((bundle) =>
      readPatientEmail(bundle).toLowerCase(),
    );

    expect(new Set(emails).size).toBe(emails.length);
  });

  it("should have records that no other patient's bundle can match, so loading one patient never changes another's", () => {
    for (const bundle of everyBundle) {
      const otherResources = everyBundle
        .filter((otherBundle) => otherBundle !== bundle)
        .flatMap(listResources);
      for (const { request } of listOwnRecordEntries(bundle)) {
        const searchRequest = parseSearchRequest(request?.url ?? "");
        expect(
          otherResources.filter((candidate) =>
            matchesSearchRequest(candidate, searchRequest),
          ),
        ).toEqual([]);
      }
    }
  });

  it("should share each clinic, clinician and place with other patients as one identical copy, so every load writes the same one", () => {
    const sharedEntries = everyBundle.flatMap(listSharedEntries);

    for (const entry of sharedEntries) {
      const copies = sharedEntries.filter(
        ({ request }) => request?.url === entry.request?.url,
      );
      for (const copy of copies) {
        expect(copy).toEqual(entry);
      }
    }
  });
});

describe("every example dependent", () => {
  it("should name as their contact the email of an example patient, whose account opens their record", () => {
    const patientEmails = exampleBundles.map((bundle) =>
      readPatientEmail(bundle).toLowerCase(),
    );

    for (const bundle of dependentBundles) {
      expect(patientEmails).toContain(readContactEmail(bundle).toLowerCase());
    }
  });

  it("should have no email of their own, since they have no account", () => {
    for (const bundle of dependentBundles) {
      expect(() => readPatientEmail(bundle)).toThrow();
    }
  });
});

describe("the demo patients' journeys", () => {
  it("should give Theo Walsh, Eleanor Walsh's dependent, his asthma and his weight from Pine Family Clinic, with his well-child visit to come", () => {
    expect(summarizeJourney(dependentBundles[0])).toEqual({
      sources: ["Pine Family Clinic"],
      currentPlans: [],
      pastPlans: [],
      conditions: [
        `Asthma · ${CONDITION_CLINICAL_STATUS.ACTIVE} · Pine Family Clinic`,
      ],
      prescriptions: [],
      measurements: ["Body weight · 26 kg · Pine Family Clinic"],
      visitsToCome: [
        "Well-child visit · Pine Family Clinic · 2026-11-10T09:00:00-06:00",
      ],
      pastVisits: [],
      careTeam: [],
    });
  });

  it("should give Marcus Bell two clinics with an active plan each, Oak Dermatology for psoriasis and Maple Dental for his gums, and a cleaning to come", () => {
    expect(summarizeJourney(findExampleBundle("Marcus Bell"))).toEqual({
      sources: ["Oak Dermatology", "Harbor Laboratory", "Maple Dental"],
      currentPlans: [
        "Psoriasis follow-up · Oak Dermatology",
        "Gum care follow-up · Maple Dental",
      ],
      pastPlans: [],
      conditions: [
        `Psoriasis · ${CONDITION_CLINICAL_STATUS.ACTIVE} · Oak Dermatology`,
        `Gingivitis · ${CONDITION_CLINICAL_STATUS.ACTIVE} · Maple Dental`,
      ],
      prescriptions: [
        `Calcipotriene 0.005% cream · ${MEDICATION_REQUEST_STATUS.ACTIVE} · Oak Dermatology`,
      ],
      measurements: ["Hemoglobin · 14.2 g/dL · Harbor Laboratory"],
      visitsToCome: [
        "Follow-up cleaning · Maple Dental · 2026-11-10T09:30:00-06:00",
      ],
      pastVisits: [
        "Gum care visit · Maple Dental",
        "Psoriasis visit · Oak Dermatology",
      ],
      careTeam: [
        "Dr. Mira Chen · Dermatologist · Oak Dermatology",
        "Dr. Lena Park · Dentist · Maple Dental",
      ],
    });
  });

  it("should give Sofia Ramirez ongoing acne care at one clinic, Oak Dermatology, with her follow-up to come", () => {
    expect(summarizeJourney(findExampleBundle("Sofia Ramirez"))).toEqual({
      sources: ["Oak Dermatology"],
      currentPlans: ["Acne follow-up · Oak Dermatology"],
      pastPlans: [],
      conditions: [
        `Acne · ${CONDITION_CLINICAL_STATUS.ACTIVE} · Oak Dermatology`,
      ],
      prescriptions: [
        `Adapalene 0.1% gel · ${MEDICATION_REQUEST_STATUS.ACTIVE} · Oak Dermatology`,
      ],
      measurements: [],
      visitsToCome: [
        "Acne follow-up · Oak Dermatology · 2026-11-04T11:00:00-06:00",
      ],
      pastVisits: ["Acne visit · Oak Dermatology"],
      careTeam: ["Dr. Mira Chen · Dermatologist · Oak Dermatology"],
    });
  });

  it("should give Maya Thompson her first visit to come at Oak Dermatology and no other record", () => {
    expect(summarizeJourney(findExampleBundle("Maya Thompson"))).toEqual({
      sources: ["Oak Dermatology"],
      currentPlans: [],
      pastPlans: [],
      conditions: [],
      prescriptions: [],
      measurements: [],
      visitsToCome: [
        "First visit · Oak Dermatology · 2026-11-05T09:30:00-06:00",
      ],
      pastVisits: [],
      careTeam: [],
    });
  });

  it("should give Daniel Okafor a first visit to come at a new clinic, Westside Primary Care, and his earlier blood pressure care from Pine Family Clinic, where his use of amlodipine is not confirmed", () => {
    expect(summarizeJourney(findExampleBundle("Daniel Okafor"))).toEqual({
      sources: [
        "Westside Primary Care",
        "Harbor Laboratory",
        "Pine Family Clinic",
      ],
      currentPlans: [],
      pastPlans: ["Blood pressure care · Pine Family Clinic"],
      conditions: [
        `Hypertension · ${CONDITION_CLINICAL_STATUS.ACTIVE} · Pine Family Clinic`,
      ],
      prescriptions: [
        `Amlodipine 5 mg tablet · ${MEDICATION_REQUEST_STATUS.UNKNOWN} · Pine Family Clinic`,
      ],
      measurements: [
        "Blood pressure · 142 mmHg / 90 mmHg · Pine Family Clinic",
        "Creatinine · 0.9 mg/dL · Harbor Laboratory",
      ],
      visitsToCome: [
        "First visit · Westside Primary Care · 2026-11-04T09:00:00-06:00",
      ],
      pastVisits: ["Blood pressure visit · Pine Family Clinic"],
      careTeam: [
        "Dr. Owen Brooks · Primary care physician · Westside Primary Care",
      ],
    });
  });

  it("should give Grace Adeyemi past care only: two finished plans, a resolved condition, a finished prescription and past visits", () => {
    expect(summarizeJourney(findExampleBundle("Grace Adeyemi"))).toEqual({
      sources: ["Oak Dermatology", "Harbor Laboratory", "Maple Dental"],
      currentPlans: [],
      pastPlans: [
        "Dermatitis care · Oak Dermatology",
        "Dental checkup · Maple Dental",
      ],
      conditions: [
        `Contact dermatitis · ${CONDITION_CLINICAL_STATUS.RESOLVED} · Oak Dermatology`,
      ],
      prescriptions: [
        `Hydrocortisone 1% cream · ${MEDICATION_REQUEST_STATUS.COMPLETED} · Oak Dermatology`,
      ],
      measurements: ["Hemoglobin · 13.1 g/dL · Harbor Laboratory"],
      visitsToCome: [],
      pastVisits: [
        "Dental checkup · Maple Dental",
        "Dermatitis visit · Oak Dermatology",
      ],
      careTeam: [
        "Dr. Mira Chen · Dermatologist · Oak Dermatology",
        "Dr. Lena Park · Dentist · Maple Dental",
      ],
    });
  });

  it("should give Liam Carter one urgent care visit for strep throat: his temperature, a positive rapid strep test and a finished course of amoxicillin", () => {
    expect(summarizeJourney(findExampleBundle("Liam Carter"))).toEqual({
      sources: ["Cedar Urgent Care"],
      currentPlans: [],
      pastPlans: [],
      conditions: [
        `Strep throat · ${CONDITION_CLINICAL_STATUS.RESOLVED} · Cedar Urgent Care`,
      ],
      prescriptions: [
        `Amoxicillin 500 mg capsule · ${MEDICATION_REQUEST_STATUS.COMPLETED} · Cedar Urgent Care`,
      ],
      measurements: [
        "Body temperature · 101.5 °F · Cedar Urgent Care",
        "Rapid strep test · Positive · Cedar Urgent Care",
      ],
      visitsToCome: [],
      pastVisits: ["Sore throat visit · Cedar Urgent Care"],
      careTeam: [],
    });
  });
});

describe("readDependentBundles", () => {
  it("should read each bundle in data/example/dependents with its path, apart from the patients who have an account", () => {
    expect(dependentFiles.map(({ filePath }) => filePath)).toEqual([
      "data/example/dependents/theo-walsh.json",
    ]);
  });
});

describe("readExampleBundles", () => {
  it("should read each bundle in data/example with its path, in the order of their file names", () => {
    expect(exampleFiles.map(({ filePath }) => filePath)).toEqual([
      "data/example/daniel-okafor.json",
      "data/example/eleanor-walsh.json",
      "data/example/grace-adeyemi.json",
      "data/example/liam-carter.json",
      "data/example/marcus-bell.json",
      "data/example/maya-thompson.json",
      "data/example/sofia-ramirez.json",
    ]);
  });
});

describe("parseExampleBundle", () => {
  it("should name the file when its content is not valid JSON", () => {
    expect(() =>
      parseExampleBundle("data/example/broken.json", '{ "resourceType": '),
    ).toThrow(/^data\/example\/broken\.json is not valid JSON: /);
  });
});

describe("moveDatesToDay", () => {
  it("moves the prototype's demo day to the load day", () => {
    expect(moveDatesToDay(exampleBundle, LOAD_DAY).timestamp).toBe(
      "2026-11-17T00:00:00-06:00",
    );
  });

  it("moves every date by the same number of days, keeping its Central clock time", () => {
    const originalDates = collectDates(exampleBundle);
    const movedDates = collectDates(moveDatesToDay(exampleBundle, LOAD_DAY));

    expect(originalDates).toHaveLength(DATES_IN_EXAMPLE);
    expect(movedDates).toHaveLength(DATES_IN_EXAMPLE);
    movedDates.forEach((movedDate, index) => {
      const originalDate = originalDates[index];
      expect(countDaysBetween(originalDate, movedDate)).toBe(DAYS_TO_LOAD_DAY);
      expect(movedDate.slice(DAY_LENGTH, CLOCK_TIME_LENGTH)).toBe(
        originalDate.slice(DAY_LENGTH, CLOCK_TIME_LENGTH),
      );
    });
    expect(movedDates).toContain("2026-11-22T10:30:00-06:00");
  });

  it("gives a moved time the Central offset of its new day, across daylight saving time", () => {
    const fallDates = collectDates(moveDatesToDay(exampleBundle, LOAD_DAY));
    const summerDates = collectDates(
      moveDatesToDay(exampleBundle, SUMMER_LOAD_DAY),
    );

    expect(fallDates).toContain("2026-11-07T09:00:00-06:00");
    expect(summerDates).toContain("2027-07-06T10:30:00-05:00");
    expect(summerDates).toContain("2027-06-21T09:00:00-05:00");
  });

  it("writes a time recorded in another offset as the Central clock time it stands for", () => {
    const bundle = bundleOf("2026-10-29T00:00:00-05:00", {
      resourceType: RESOURCE_TYPE.OBSERVATION,
      status: OBSERVATION_STATUS.FINAL,
      code: { text: "Example measurement" },
      issued: "2026-10-20T14:00:00.250Z",
    });

    const [{ resource }] = moveDatesToDay(bundle, LOAD_DAY).entry ?? [];

    expect(resource).toMatchObject({ issued: "2026-11-08T09:00:00.25-06:00" });
  });

  it("moves dates across a month and a year", () => {
    const bundle = bundleOf("2026-12-30T00:00:00-06:00", {
      resourceType: RESOURCE_TYPE.CONDITION,
      subject: { display: "Example patient" },
      recordedDate: "2026-12-30",
      onsetDateTime: "2026-02-28T08:00:00-06:00",
    });

    const [{ resource }] =
      moveDatesToDay(bundle, Temporal.PlainDate.from("2027-01-02")).entry ?? [];

    expect(resource).toMatchObject({
      recordedDate: "2027-01-02",
      onsetDateTime: "2026-03-03T08:00:00-06:00",
    });
  });

  it("moves a date in the first century as written", () => {
    const bundle = bundleOf("2026-10-29T00:00:00-05:00", {
      resourceType: RESOURCE_TYPE.CONDITION,
      subject: { display: "Example patient" },
      recordedDate: "0050-01-01",
    });

    const [{ resource }] = moveDatesToDay(bundle, LOAD_DAY).entry ?? [];

    expect(resource).toMatchObject({ recordedDate: "0050-01-20" });
  });

  it("moves a date that also has an extension", () => {
    const bundle = bundleOf("2026-10-29T00:00:00-05:00", {
      resourceType: RESOURCE_TYPE.CONDITION,
      subject: { display: "Example patient" },
      recordedDate: "2026-10-20",
      _recordedDate: NOT_RECORDED_EXTENSION,
    } as Resource);

    const [{ resource }] = moveDatesToDay(bundle, LOAD_DAY).entry ?? [];

    expect(resource).toMatchObject({
      recordedDate: "2026-11-08",
      _recordedDate: NOT_RECORDED_EXTENSION,
    });
  });

  it("moves each date in a list, with or without an extension, skipping a place that holds only an extension", () => {
    const bundle = bundleOf("2026-10-29T00:00:00-05:00", {
      resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
      status: MEDICATION_REQUEST_STATUS.ACTIVE,
      intent: MEDICATION_REQUEST_INTENT.ORDER,
      subject: { display: "Example patient" },
      medicationCodeableConcept: { text: "Example medicine" },
      dosageInstruction: [
        {
          timing: {
            event: [null, "2026-10-20T08:00:00-05:00", "2026-10-21"],
            _event: [NOT_RECORDED_EXTENSION, NOT_RECORDED_EXTENSION, null],
          },
        },
      ],
    } as unknown as Resource);

    const [{ resource }] = moveDatesToDay(bundle, LOAD_DAY).entry ?? [];

    expect(resource).toMatchObject({
      dosageInstruction: [
        {
          timing: {
            event: [null, "2026-11-08T08:00:00-06:00", "2026-11-09"],
          },
        },
      ],
    });
  });

  it("leaves the bundle it is given as it is", () => {
    const original = structuredClone(exampleBundle);

    moveDatesToDay(exampleBundle, LOAD_DAY);

    expect(exampleBundle).toEqual(original);
  });

  it.each(["2024-03", "2026-10-20T08:00"])(
    "refuses %s, which cannot move by whole days",
    (date) => {
      const bundle = bundleOf("2026-10-29T00:00:00-05:00", {
        resourceType: RESOURCE_TYPE.CONDITION,
        subject: { display: "Example patient" },
        recordedDate: date,
      });

      expect(() => moveDatesToDay(bundle, LOAD_DAY)).toThrow(
        `${date} cannot move by days`,
      );
    },
  );

  it("refuses a bundle with no timestamp to move dates from", () => {
    const bundle: Bundle = { ...exampleBundle, timestamp: undefined };

    expect(() => moveDatesToDay(bundle, LOAD_DAY)).toThrow(
      "The example bundle needs a timestamp to move dates from.",
    );
  });
});

describe("readPatientName", () => {
  it("reads the first and last name Medplum's invite asks for", () => {
    expect(readPatientName(exampleBundle)).toEqual({
      firstName: "Eleanor",
      lastName: "Walsh",
    });
  });

  it.each([
    ["no name", undefined],
    ["no family name", [{ given: ["Eleanor"] }]],
    ["no given name", [{ family: "Walsh" }]],
  ])("refuses a patient with %s", (_case, name) => {
    expect(() => readPatientName(withPatientName(name))).toThrow(
      "The example patient needs a given and a family name: Medplum's invite asks for both.",
    );
  });
});

describe("readPatientEmail", () => {
  it("should read the email the patient's account signs in with from their record", () => {
    expect(readPatientEmail(exampleBundle)).toBe("eleanor.walsh@example.com");
  });

  it("should read the email after other contact details", () => {
    const bundle = copyWithPatientChanges({
      telecom: [
        { system: CONTACT_POINT_SYSTEM.PHONE, value: "555-0100" },
        {
          system: CONTACT_POINT_SYSTEM.EMAIL,
          value: "eleanor.walsh@example.com",
        },
      ],
    });

    expect(readPatientEmail(bundle)).toBe("eleanor.walsh@example.com");
  });

  it.each<[string, Patient["telecom"]]>([
    ["no contact details", undefined],
    [
      "only a phone number",
      [{ system: CONTACT_POINT_SYSTEM.PHONE, value: "555-0100" }],
    ],
    ["an email with no address", [{ system: CONTACT_POINT_SYSTEM.EMAIL }]],
  ])("should refuse a patient with %s, naming them", (_case, telecom) => {
    expect(() => readPatientEmail(copyWithPatientChanges({ telecom }))).toThrow(
      "Example patient Eleanor Walsh needs an email in the telecom of their record: their account signs in with it.",
    );
  });

  it("should refuse a patient with two emails, since their account signs in with one", () => {
    const bundle = copyWithPatientChanges({
      telecom: [
        {
          system: CONTACT_POINT_SYSTEM.EMAIL,
          value: "eleanor.walsh@example.com",
        },
        { system: CONTACT_POINT_SYSTEM.EMAIL, value: "eleanor@example.com" },
      ],
    });

    expect(() => readPatientEmail(bundle)).toThrow(
      "Example patient Eleanor Walsh has 2 emails in the telecom of their record, so the loader cannot tell which one their account signs in with. Keep only that one.",
    );
  });
});

describe("readContactEmail", () => {
  const [dependentBundle] = dependentBundles;

  const withContact = (contact: Patient["contact"]): Bundle => ({
    ...dependentBundle,
    entry: dependentBundle.entry?.map((entry) =>
      isResource<Patient>(entry.resource, RESOURCE_TYPE.PATIENT)
        ? { ...entry, resource: { ...entry.resource, contact } }
        : entry,
    ),
  });

  it("should read the email of the dependent's contact, whose account opens their record", () => {
    expect(readContactEmail(dependentBundle)).toBe("eleanor.walsh@example.com");
  });

  it("should read the email after the contact's other details", () => {
    expect(
      readContactEmail(
        withContact([
          {
            telecom: [
              { system: CONTACT_POINT_SYSTEM.PHONE, value: "555-0100" },
              {
                system: CONTACT_POINT_SYSTEM.EMAIL,
                value: "eleanor.walsh@example.com",
              },
            ],
          },
        ]),
      ),
    ).toBe("eleanor.walsh@example.com");
  });

  it.each<[string, Patient["contact"]]>([
    ["no contact", undefined],
    [
      "a contact with only a phone number",
      [
        {
          telecom: [{ system: CONTACT_POINT_SYSTEM.PHONE, value: "555-0100" }],
        },
      ],
    ],
    [
      "a contact email with no address",
      [{ telecom: [{ system: CONTACT_POINT_SYSTEM.EMAIL }] }],
    ],
    [
      "two contacts with an email each",
      [
        {
          telecom: [
            {
              system: CONTACT_POINT_SYSTEM.EMAIL,
              value: "eleanor.walsh@example.com",
            },
          ],
        },
        {
          telecom: [
            {
              system: CONTACT_POINT_SYSTEM.EMAIL,
              value: "maya.thompson@example.com",
            },
          ],
        },
      ],
    ],
  ])("should refuse a dependent with %s, naming them", (_case, contact) => {
    expect(() => readContactEmail(withContact(contact))).toThrow(
      "Example patient Theo Walsh needs one email among the contacts of their record: the account with that email opens their record.",
    );
  });
});

describe("assertEveryEntrySucceeded", () => {
  it("accepts a response where every resource was created or updated", () => {
    expect(() =>
      assertEveryEntrySucceeded(
        transactionResponse([responseEntry(created), responseEntry(allOk)]),
      ),
    ).not.toThrow();
  });

  it("names what Medplum refused", () => {
    expect(() =>
      assertEveryEntrySucceeded(
        transactionResponse([
          responseEntry(allOk),
          responseEntry(badRequest("Missing required property")),
        ]),
      ),
    ).toThrow(
      "Medplum refused part of the example data: Missing required property",
    );
  });
});

describe("findPatient", () => {
  it("finds the saved patient in Medplum's response", () => {
    const patient: Patient = { resourceType: RESOURCE_TYPE.PATIENT, id: "1" };

    expect(
      findPatient(
        transactionResponse([
          responseEntry(created, {
            resourceType: RESOURCE_TYPE.ORGANIZATION,
            id: "2",
          }),
          responseEntry(created, patient),
        ]),
      ),
    ).toBe(patient);
  });

  it("refuses a response with no saved patient", () => {
    expect(() =>
      findPatient(
        transactionResponse([
          responseEntry(created, { resourceType: RESOURCE_TYPE.PATIENT }),
        ]),
      ),
    ).toThrow("Medplum's response holds no patient.");
  });
});
