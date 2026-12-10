import {
  AccessPolicyInteraction,
  capitalize,
  createReference,
  evalFhirPathTyped,
  getReferenceString,
  getSearchParameters,
  satisfiedAccessPolicy,
  toTypedValue,
  type WithId,
} from "@medplum/core";
import { readJson } from "@medplum/definitions";
import type {
  AccessPolicy,
  AllergyIntolerance,
  Appointment,
  Bundle,
  CarePlan,
  CareTeam,
  CodeSystem,
  CodeSystemConcept,
  Coding,
  Condition,
  Consent,
  DiagnosticReport,
  Goal,
  HealthcareService,
  Immunization,
  List,
  Location,
  Medication,
  MedicationRequest,
  Observation,
  Organization,
  Patient,
  Procedure,
  Reference,
  Resource,
  Schedule,
  ServiceRequest,
  Slot,
} from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import familyAccessPolicy from "../../../../data/core/family-access-policy.json";
import limitedFamilyAccessPolicy from "../../../../data/core/limited-family-access-policy.json";
import patientAccessPolicy from "../../../../data/core/patient-access-policy.json";
import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  CARE_PLAN_INTENT,
  CARE_PLAN_STATUS,
  CARE_TEAM_STATUS,
  CODE_SYSTEM,
  CODE_SYSTEM_CONCEPT_PROPERTY,
  CONDITION_CLINICAL_STATUS,
  CONDITION_VERIFICATION_STATUS,
  CONFIDENTIALITY,
  CONSENT_CODING,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  DIAGNOSTIC_REPORT_STATUS,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  GOAL_ACHIEVEMENT_STATUS,
  GOAL_LIFECYCLE_STATUS,
  IMAGING_SERVICE_SECTION,
  IDENTIFIER_SYSTEM,
  IMMUNIZATION_STATUS,
  IMMUNIZATION_STATUS_REASON,
  IMMUNIZATION_SUBPOTENT_REASON,
  LABORATORY_SERVICE_SECTION,
  LIST_MODE,
  LIST_STATUS,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  OBSERVATION_CATEGORY,
  OBSERVATION_INTERPRETATION,
  OBSERVATION_INTERPRETATION_VERSION_TWO,
  OBSERVATION_STATUS,
  PATIENT_RECORD_SEARCHES,
  PROCEDURE_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SERVICE_REQUEST_INTENT,
  SERVICE_REQUEST_STATUS,
  SLOT_STATUS,
} from "./fhir";

const OTHER_CONSENT_SCOPES = [
  {
    system: CODE_SYSTEM.CONSENT_SCOPE,
    code: "adr",
    display: "Advanced Care Directive",
  },
  {
    system: CODE_SYSTEM.CONSENT_SCOPE,
    code: "treatment",
    display: "Treatment",
  },
];

describe("CODE_SYSTEM", () => {
  const terminologyBundle = readJson(
    "fhir/r4/valuesets.json",
  ) as Bundle<CodeSystem>;

  const listConceptCodes = (concepts: CodeSystemConcept[] = []): string[] =>
    concepts.flatMap((concept) => [
      concept.code,
      ...listConceptCodes(concept.concept),
    ]);

  const listCodeSystemCodes = (system: string) =>
    listConceptCodes(
      terminologyBundle.entry?.find((entry) => entry.resource?.url === system)
        ?.resource?.concept,
    );

  it.each([
    [
      CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
      ALLERGY_INTOLERANCE_CLINICAL_STATUS,
    ],
    [
      CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
      ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
    ],
    [CODE_SYSTEM.CONDITION_CLINICAL, CONDITION_CLINICAL_STATUS],
    [CODE_SYSTEM.CONDITION_VERIFICATION, CONDITION_VERIFICATION_STATUS],
    [CODE_SYSTEM.GOAL_ACHIEVEMENT, GOAL_ACHIEVEMENT_STATUS],
  ])("names every code of %s, and only those", (system, codes) => {
    expect(Object.values(codes).toSorted()).toEqual(
      listCodeSystemCodes(system).toSorted(),
    );
  });

  it("names only observation categories that FHIR defines", () => {
    expect(listCodeSystemCodes(CODE_SYSTEM.OBSERVATION_CATEGORY)).toEqual(
      expect.arrayContaining(Object.values(OBSERVATION_CATEGORY)),
    );
  });

  const listConcepts = (
    concepts: CodeSystemConcept[] = [],
  ): CodeSystemConcept[] =>
    concepts.flatMap((concept) => [concept, ...listConcepts(concept.concept)]);

  const listHl7Concepts = (fileName: string, system: string) =>
    listConcepts(
      (readJson(fileName) as Bundle<CodeSystem>).entry?.find(
        (entry) => entry.resource?.url === system,
      )?.resource?.concept,
    );

  const isSelectable = ({ property }: CodeSystemConcept) =>
    !property?.some(
      ({ code, valueBoolean }) =>
        code === CODE_SYSTEM_CONCEPT_PROPERTY.NOT_SELECTABLE && valueBoolean,
    );

  const nameAsHl7Does = ({ code, display }: CodeSystemConcept) => ({
    code,
    display: capitalize(display ?? ""),
  });

  const sortByCode = <Interpretation extends { code: string }>(
    interpretations: Interpretation[],
  ) =>
    interpretations.toSorted((first, second) =>
      first.code.localeCompare(second.code),
    );

  it("names every observation interpretation HL7 version 3 defines, deprecated ones included, as HL7 names it, and only those", () => {
    expect(sortByCode(Object.values(OBSERVATION_INTERPRETATION))).toEqual(
      sortByCode(
        listHl7Concepts(
          "fhir/r4/v3-codesystems.json",
          CODE_SYSTEM.OBSERVATION_INTERPRETATION,
        )
          .filter(isSelectable)
          .map(nameAsHl7Does),
      ),
    );
  });

  it("names every observation interpretation of HL7 version 2 that version 3 lacks, as HL7 names it, and only those", () => {
    const versionThreeCodes = new Set<string>(
      Object.values(OBSERVATION_INTERPRETATION).map(({ code }) => code),
    );

    expect(
      sortByCode(Object.values(OBSERVATION_INTERPRETATION_VERSION_TWO)),
    ).toEqual(
      sortByCode(
        listHl7Concepts(
          "fhir/r4/v2-tables.json",
          CODE_SYSTEM.OBSERVATION_INTERPRETATION_VERSION_TWO,
        )
          .filter(({ code }) => !versionThreeCodes.has(code))
          .map(nameAsHl7Does),
      ),
    );
  });

  const listHl7CodesAndNames = (fileName: string, system: string) =>
    listHl7Concepts(fileName, system).map(({ code, display }) => ({
      code,
      display,
    }));

  it("names reasons a vaccine was not given only as HL7 version 3 does", () => {
    expect(
      listHl7CodesAndNames(
        "fhir/r4/v3-codesystems.json",
        CODE_SYSTEM.ACT_REASON,
      ),
    ).toEqual(
      expect.arrayContaining(Object.values(IMMUNIZATION_STATUS_REASON)),
    );
  });

  it("names every reason FHIR defines for a subpotent dose, as FHIR names it, and only those", () => {
    const definedReasons = listHl7CodesAndNames(
      "fhir/r4/valuesets.json",
      CODE_SYSTEM.IMMUNIZATION_SUBPOTENT_REASON,
    );
    const namedReasons = Object.values(IMMUNIZATION_SUBPOTENT_REASON);
    expect(namedReasons).toHaveLength(definedReasons.length);
    expect(namedReasons).toEqual(expect.arrayContaining(definedReasons));
  });

  it("names family roles, the restricted labels and opting in as HL7 version 3 names them", () => {
    expect(
      listHl7CodesAndNames(
        "fhir/r4/v3-codesystems.json",
        CODE_SYSTEM.ROLE_CODE,
      ),
    ).toEqual(
      expect.arrayContaining(
        Object.values(FAMILY_ROLE).map(({ code, display }) => ({
          code,
          display,
        })),
      ),
    );
    expect(
      listHl7CodesAndNames(
        "fhir/r4/v3-codesystems.json",
        CODE_SYSTEM.CONFIDENTIALITY,
      ),
    ).toEqual(
      expect.arrayContaining(
        Object.values(CONFIDENTIALITY).map(({ code, display }) => ({
          code,
          display,
        })),
      ),
    );
    expect(
      listHl7CodesAndNames("fhir/r4/v3-codesystems.json", CODE_SYSTEM.ACT_CODE),
    ).toContainEqual({
      code: CONSENT_CODING.OPT_IN.code,
      display: CONSENT_CODING.OPT_IN.display,
    });
  });

  it("names the privacy consent scope as FHIR names it", () => {
    expect(
      listHl7CodesAndNames("fhir/r4/valuesets.json", CODE_SYSTEM.CONSENT_SCOPE),
    ).toContainEqual({
      code: CONSENT_CODING.PRIVACY_CONSENT.code,
      display: CONSENT_CODING.PRIVACY_CONSENT.display,
    });
  });

  it.each(OTHER_CONSENT_SCOPES)(
    "names the consent scope $display, used in the policy tests, as FHIR names it",
    ({ code, display }) => {
      expect(
        listHl7CodesAndNames(
          "fhir/r4/valuesets.json",
          CODE_SYSTEM.CONSENT_SCOPE,
        ),
      ).toContainEqual({ code, display });
    },
  );

  it("names only diagnostic service sections that HL7 version 2 defines", () => {
    const diagnosticServiceSectionCodes = listHl7Concepts(
      "fhir/r4/v2-tables.json",
      CODE_SYSTEM.DIAGNOSTIC_SERVICE_SECTION,
    ).map(({ code }) => code);
    expect(diagnosticServiceSectionCodes).toEqual(
      expect.arrayContaining([
        ...Object.values(LABORATORY_SERVICE_SECTION),
        ...Object.values(IMAGING_SERVICE_SECTION),
      ]),
    );
  });
});

describe("SEARCH_PARAMETER", () => {
  it("names only search parameters that FHIR defines for the portal's resource types", () => {
    const definedSearchParameterNames = new Set(
      Object.values(RESOURCE_TYPE).flatMap((resourceType) =>
        Object.keys(getSearchParameters(resourceType) ?? {}),
      ),
    );

    for (const searchParameterName of Object.values(SEARCH_PARAMETER)) {
      expect(definedSearchParameterNames).toContain(searchParameterName);
    }
  });
});

describe("patient access policy", () => {
  const PATIENT_VARIABLE = "%patient";
  const PROFILE_VARIABLE = "%profile";
  const quinn: WithId<Patient> = {
    resourceType: RESOURCE_TYPE.PATIENT,
    id: "quinn",
  };
  const harper: WithId<Patient> = {
    resourceType: RESOURCE_TYPE.PATIENT,
    id: "harper",
  };
  const rowan: WithId<Patient> = {
    resourceType: RESOURCE_TYPE.PATIENT,
    id: "rowan",
  };

  const buildRecordAbout: Record<
    string,
    (patient: Reference<Patient>) => Resource
  > = {
    [RESOURCE_TYPE.APPOINTMENT]: (patient): Appointment => ({
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.BOOKED,
      participant: [
        { actor: patient, status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED },
      ],
    }),
    [RESOURCE_TYPE.CARE_PLAN]: (patient): CarePlan => ({
      resourceType: RESOURCE_TYPE.CARE_PLAN,
      status: CARE_PLAN_STATUS.ACTIVE,
      intent: CARE_PLAN_INTENT.PLAN,
      subject: patient,
    }),
    [RESOURCE_TYPE.CARE_TEAM]: (patient): CareTeam => ({
      resourceType: RESOURCE_TYPE.CARE_TEAM,
      status: CARE_TEAM_STATUS.ACTIVE,
      subject: patient,
      participant: [{ member: { display: "Dr. Mira Synthetic" } }],
    }),
    [RESOURCE_TYPE.GOAL]: (patient): Goal => ({
      resourceType: RESOURCE_TYPE.GOAL,
      lifecycleStatus: GOAL_LIFECYCLE_STATUS.ACTIVE,
      description: { text: "Fewer eczema flare-ups" },
      subject: patient,
    }),
    [RESOURCE_TYPE.SERVICE_REQUEST]: (patient): ServiceRequest => ({
      resourceType: RESOURCE_TYPE.SERVICE_REQUEST,
      status: SERVICE_REQUEST_STATUS.ACTIVE,
      intent: SERVICE_REQUEST_INTENT.ORDER,
      code: { text: "Patch testing" },
      subject: patient,
    }),
    [RESOURCE_TYPE.ALLERGY_INTOLERANCE]: (patient): AllergyIntolerance => ({
      resourceType: RESOURCE_TYPE.ALLERGY_INTOLERANCE,
      patient,
    }),
    [RESOURCE_TYPE.CONDITION]: (patient): Condition => ({
      resourceType: RESOURCE_TYPE.CONDITION,
      subject: patient,
    }),
    [RESOURCE_TYPE.DIAGNOSTIC_REPORT]: (patient): DiagnosticReport => ({
      resourceType: RESOURCE_TYPE.DIAGNOSTIC_REPORT,
      status: DIAGNOSTIC_REPORT_STATUS.FINAL,
      code: { text: "Vitamin D" },
      subject: patient,
    }),
    [RESOURCE_TYPE.LIST]: (patient): List => ({
      resourceType: RESOURCE_TYPE.LIST,
      status: LIST_STATUS.CURRENT,
      mode: LIST_MODE.WORKING,
      subject: patient,
    }),
    [RESOURCE_TYPE.MEDICATION_REQUEST]: (patient): MedicationRequest => ({
      resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
      status: MEDICATION_REQUEST_STATUS.ACTIVE,
      intent: MEDICATION_REQUEST_INTENT.ORDER,
      medicationCodeableConcept: { text: "Triamcinolone 0.1% cream" },
      subject: patient,
    }),
    [RESOURCE_TYPE.OBSERVATION]: (patient): Observation => ({
      resourceType: RESOURCE_TYPE.OBSERVATION,
      status: OBSERVATION_STATUS.FINAL,
      code: { text: "Blood pressure" },
      subject: patient,
    }),
    [RESOURCE_TYPE.PROCEDURE]: (patient): Procedure => ({
      resourceType: RESOURCE_TYPE.PROCEDURE,
      status: PROCEDURE_STATUS.COMPLETED,
      code: { text: "Skin biopsy" },
      subject: patient,
    }),
    [RESOURCE_TYPE.IMMUNIZATION]: (patient): Immunization => ({
      resourceType: RESOURCE_TYPE.IMMUNIZATION,
      status: IMMUNIZATION_STATUS.COMPLETED,
      vaccineCode: { text: "Influenza vaccine" },
      patient,
      occurrenceDateTime: "2025-10-06",
    }),
  };

  const fillPolicy = (
    accessPolicy: AccessPolicy,
    patient: WithId<Patient>,
    accountPatient: WithId<Patient>,
  ): AccessPolicy => {
    // Medplum's server fills in `%patient.id` before `%patient` (buildAccessPolicyResources), and the test must see the policy as the server does.
    const filledPolicy: AccessPolicy = JSON.parse(
      JSON.stringify(accessPolicy)
        .replaceAll(`${PATIENT_VARIABLE}.id`, patient.id)
        .replaceAll(PATIENT_VARIABLE, getReferenceString(patient))
        .replaceAll(PROFILE_VARIABLE, getReferenceString(accountPatient)),
    );
    return filledPolicy;
  };

  const fillPolicyFor = (
    patient: WithId<Patient>,
    accountPatient = patient,
  ): AccessPolicy =>
    fillPolicy(patientAccessPolicy as AccessPolicy, patient, accountPatient);

  const fillFamilyPolicyFor = (
    dependent: WithId<Patient>,
    accountPatient: WithId<Patient>,
  ): AccessPolicy =>
    fillPolicy(familyAccessPolicy as AccessPolicy, dependent, accountPatient);

  const combinePolicies = (
    ...accessPolicies: AccessPolicy[]
  ): AccessPolicy => ({
    resourceType: RESOURCE_TYPE.ACCESS_POLICY,
    resource: accessPolicies.flatMap(({ resource }) => resource ?? []),
  });

  const listAllowedInteractions = (
    record: Resource,
    accessPolicy: AccessPolicy,
  ): AccessPolicyInteraction[] =>
    Object.values(AccessPolicyInteraction).filter((interaction) =>
      satisfiedAccessPolicy(record, interaction, accessPolicy),
    );

  const policyResourceTypes = [
    ...new Set(
      patientAccessPolicy.resource.map(
        (policyResource) => policyResource.resourceType,
      ),
    ),
  ];

  const bookingResourceTypes: string[] = [
    RESOURCE_TYPE.HEALTHCARE_SERVICE,
    RESOURCE_TYPE.SCHEDULE,
    RESOURCE_TYPE.SLOT,
  ];

  const listOwnRecordInteractions = (resourceType: string) =>
    (resourceType === RESOURCE_TYPE.APPOINTMENT
      ? [AccessPolicyInteraction.CREATE, AccessPolicyInteraction.SEARCH]
      : [AccessPolicyInteraction.SEARCH]
    ).toSorted();

  const resourceTypesAboutNoPatient: string[] = [
    RESOURCE_TYPE.LOCATION,
    RESOURCE_TYPE.MEDICATION,
    RESOURCE_TYPE.ORGANIZATION,
  ];
  const resourceTypesCheckedApart: string[] = [
    ...resourceTypesAboutNoPatient,
    ...bookingResourceTypes,
    RESOURCE_TYPE.CONSENT,
    RESOURCE_TYPE.PATIENT,
  ];
  const patientRecordTypes = policyResourceTypes.filter(
    (resourceType) => !resourceTypesCheckedApart.includes(resourceType),
  );

  it("asks when records were last received from every record type a patient may search, by the parameter the policy limits it with", () => {
    const recordCriteria = patientAccessPolicy.resource.flatMap(
      ({ criteria, interaction, resourceType }) =>
        criteria &&
        interaction.includes(AccessPolicyInteraction.SEARCH) &&
        resourceType !== RESOURCE_TYPE.CONSENT &&
        resourceType !== RESOURCE_TYPE.LIST &&
        resourceType !== RESOURCE_TYPE.PATIENT
          ? [criteria]
          : [],
    );

    expect(
      PATIENT_RECORD_SEARCHES.map(
        ({ patientParameter, resourceType }) =>
          `${resourceType}?${patientParameter}=%patient`,
      ).toSorted(),
    ).toEqual(recordCriteria.toSorted());
  });

  it("has a record to check for each resource type it grants", () => {
    expect(
      [
        ...Object.keys(buildRecordAbout),
        ...resourceTypesCheckedApart,
      ].toSorted(),
    ).toEqual(policyResourceTypes.toSorted());
  });

  it("lets every patient only read a medicine or one of its versions, which are about no patient, so no patient can search for the medicines another patient takes", () => {
    const medication: Medication = {
      resourceType: RESOURCE_TYPE.MEDICATION,
      code: { text: "Amlodipine 5 mg tablet" },
    };

    for (const patient of [quinn, harper]) {
      expect(
        listAllowedInteractions(medication, fillPolicyFor(patient)),
      ).toEqual([AccessPolicyInteraction.READ, AccessPolicyInteraction.VREAD]);
    }
  });

  it("lets every patient only read a clinic's place by its identifier, never search places, so no patient can find where another patient's visits are", () => {
    const place: Location = {
      resourceType: RESOURCE_TYPE.LOCATION,
      name: "Oak Synthetic Dermatology, Austin",
      address: { line: ["120 Example Lane"], city: "Austin", state: "TX" },
    };

    for (const patient of [quinn, harper]) {
      expect(listAllowedInteractions(place, fillPolicyFor(patient))).toEqual([
        AccessPolicyInteraction.READ,
      ]);
    }
  });

  it("lets every patient only read a clinic by its identifier, never search clinics, so no patient can find the clinics another patient visits", () => {
    const clinic: Organization = {
      resourceType: RESOURCE_TYPE.ORGANIZATION,
      identifier: [
        {
          system: IDENTIFIER_SYSTEM.URI,
          value: "https://fhir.oak-dermatology.example",
        },
      ],
      name: "Oak Synthetic Dermatology",
    };

    for (const patient of [quinn, harper]) {
      expect(listAllowedInteractions(clinic, fillPolicyFor(patient))).toEqual([
        AccessPolicyInteraction.READ,
      ]);
    }
  });

  it("lets a patient only read and search their own Patient, and never find another patient's", () => {
    const quinnPolicy = fillPolicyFor(quinn);

    expect(listAllowedInteractions(quinn, quinnPolicy)).toEqual([
      AccessPolicyInteraction.READ,
      AccessPolicyInteraction.SEARCH,
    ]);
    expect(listAllowedInteractions(harper, quinnPolicy)).toEqual([]);
  });

  it("lets an account read and search its own Patient, only search the Patient of a dependent its membership names, and find no one else's", () => {
    const quinnWithHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillFamilyPolicyFor(harper, quinn),
    );

    expect(listAllowedInteractions(quinn, quinnWithHarperPolicy)).toEqual([
      AccessPolicyInteraction.READ,
      AccessPolicyInteraction.SEARCH,
    ]);
    expect(listAllowedInteractions(harper, quinnWithHarperPolicy)).toEqual([
      AccessPolicyInteraction.SEARCH,
    ]);
    expect(listAllowedInteractions(rowan, quinnWithHarperPolicy)).toEqual([]);
  });

  it.each(patientRecordTypes)(
    "lets an account only search the %s records of its own patient and of a dependent its membership names",
    (resourceType) => {
      const quinnWithHarperPolicy = combinePolicies(
        fillPolicyFor(quinn),
        fillFamilyPolicyFor(harper, quinn),
      );

      expect(
        listAllowedInteractions(
          buildRecordAbout[resourceType](createReference(quinn)),
          quinnWithHarperPolicy,
        ).toSorted(),
      ).toEqual(listOwnRecordInteractions(resourceType));
      expect(
        listAllowedInteractions(
          buildRecordAbout[resourceType](createReference(harper)),
          quinnWithHarperPolicy,
        ),
      ).toEqual([AccessPolicyInteraction.SEARCH]);
      expect(
        listAllowedInteractions(
          buildRecordAbout[resourceType](createReference(rowan)),
          quinnWithHarperPolicy,
        ),
      ).toEqual([]);
    },
  );

  it.each(patientRecordTypes)(
    "lets a patient only search their own %s records",
    (resourceType) => {
      const quinnPolicy = fillPolicyFor(quinn);
      const quinnRecord = buildRecordAbout[resourceType](
        createReference(quinn),
      );
      const harperRecord = buildRecordAbout[resourceType](
        createReference(harper),
      );

      expect(
        listAllowedInteractions(quinnRecord, quinnPolicy).toSorted(),
      ).toEqual(listOwnRecordInteractions(resourceType));
      expect(listAllowedInteractions(harperRecord, quinnPolicy)).toEqual([]);
    },
  );

  const REQUESTED_PERSON = "person";

  const buildRequest = (
    actor: WithId<Patient>,
    status: Consent["status"],
  ): Consent => ({
    resourceType: RESOURCE_TYPE.CONSENT,
    status,
    scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
    category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
    policyRule: { coding: [CONSENT_CODING.OPT_IN] },
    contained: [
      {
        resourceType: RESOURCE_TYPE.PATIENT,
        id: REQUESTED_PERSON,
        name: [{ given: ["Rowan"], family: "Synthetic" }],
      },
    ],
    patient: { reference: `${CONTAINED_REFERENCE_PREFIX}${REQUESTED_PERSON}` },
    provision: {
      actor: [
        {
          role: { coding: [FAMILY_ROLE.PARENT] },
          reference: createReference(actor),
        },
      ],
    },
  });

  const listWriteConstraints = (resourceType: string): string[] =>
    (patientAccessPolicy as AccessPolicy).resource?.flatMap((policyResource) =>
      policyResource.resourceType === resourceType
        ? (policyResource.writeConstraint ?? []).flatMap(({ expression }) =>
            expression ? [expression] : [],
          )
        : [],
    ) ?? [];

  const meetsWriteConstraints = (resource: Resource): boolean =>
    listWriteConstraints(resource.resourceType).every((expression) => {
      const results = evalFhirPathTyped(expression, [toTypedValue(resource)], {
        "%after": toTypedValue(resource),
      });
      return results.length === 1 && results[0].value === true;
    });

  it("lets an account only create and search the family care requests that name it as actor, through its own entry and through a dependent's", () => {
    const quinnWithHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillFamilyPolicyFor(harper, quinn),
    );

    expect(
      listAllowedInteractions(
        buildRequest(quinn, CONSENT_STATUS.PROPOSED),
        quinnWithHarperPolicy,
      ).toSorted(),
    ).toEqual(
      [
        AccessPolicyInteraction.CREATE,
        AccessPolicyInteraction.SEARCH,
      ].toSorted(),
    );
    for (const actor of [harper, rowan]) {
      expect(
        listAllowedInteractions(
          buildRequest(actor, CONSENT_STATUS.PROPOSED),
          quinnWithHarperPolicy,
        ),
      ).toEqual([]);
    }
  });

  it("lets an account read every patient its family care request refers to, so a project that checks references on write accepts the request", () => {
    const request = buildRequest(quinn, CONSENT_STATUS.PROPOSED);
    const quinnWithHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillFamilyPolicyFor(harper, quinn),
    );

    expect(request.patient?.reference).toMatch(
      new RegExp(`^${CONTAINED_REFERENCE_PREFIX}`),
    );
    expect(request.provision?.actor?.map(({ reference }) => reference)).toEqual(
      [createReference(quinn)],
    );
    expect(listAllowedInteractions(quinn, quinnWithHarperPolicy)).toContain(
      AccessPolicyInteraction.READ,
    );
  });

  const clinician = getReferenceString({
    resourceType: RESOURCE_TYPE.PRACTITIONER,
    id: "mira",
  });
  const clinicianSchedule = getReferenceString({
    resourceType: RESOURCE_TYPE.SCHEDULE,
    id: "mira-schedule",
  });
  const bookedTime = getReferenceString({
    resourceType: RESOURCE_TYPE.SLOT,
    id: "booked-time",
  });

  const buildSlot = (status: Slot["status"]): Slot => ({
    resourceType: RESOURCE_TYPE.SLOT,
    schedule: { reference: clinicianSchedule },
    status,
    start: "2026-12-14T15:00:00.000Z",
    end: "2026-12-14T15:30:00.000Z",
  });

  const buildBooking = (...patients: WithId<Patient>[]): Appointment => ({
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    status: APPOINTMENT_STATUS.BOOKED,
    start: "2026-12-14T15:00:00.000Z",
    end: "2026-12-14T15:30:00.000Z",
    slot: [{ reference: bookedTime }],
    participant: [
      {
        actor: { reference: clinician },
        status: APPOINTMENT_PARTICIPANT_STATUS.NEEDS_ACTION,
      },
      ...patients.map((patient) => ({
        actor: createReference(patient),
        status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
      })),
    ],
  });

  it("lets every patient read and search the clinics' schedules and kinds of visit, which are about no patient", () => {
    const schedule: Schedule = {
      resourceType: RESOURCE_TYPE.SCHEDULE,
      active: true,
      actor: [{ reference: clinician }],
    };
    const service: HealthcareService = {
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      active: true,
      name: "Skin concern",
    };

    for (const patient of [quinn, harper]) {
      for (const resource of [schedule, service]) {
        expect(
          listAllowedInteractions(resource, fillPolicyFor(patient)).toSorted(),
        ).toEqual(
          [
            AccessPolicyInteraction.READ,
            AccessPolicyInteraction.SEARCH,
          ].toSorted(),
        );
      }
    }
  });

  it("lets every patient read and search booked and blocked times, and create one only as busy, as Medplum's booking does", () => {
    const quinnPolicy = fillPolicyFor(quinn);

    expect(
      listAllowedInteractions(
        buildSlot(SLOT_STATUS.BUSY),
        quinnPolicy,
      ).toSorted(),
    ).toEqual(
      [
        AccessPolicyInteraction.CREATE,
        AccessPolicyInteraction.READ,
        AccessPolicyInteraction.SEARCH,
      ].toSorted(),
    );
    expect(meetsWriteConstraints(buildSlot(SLOT_STATUS.BUSY))).toBe(true);
    for (const status of [
      SLOT_STATUS.BUSY_TENTATIVE,
      SLOT_STATUS.BUSY_UNAVAILABLE,
      SLOT_STATUS.ENTERED_IN_ERROR,
      SLOT_STATUS.FREE,
    ]) {
      expect(
        listAllowedInteractions(buildSlot(status), quinnPolicy).toSorted(),
      ).toEqual(
        [
          AccessPolicyInteraction.READ,
          AccessPolicyInteraction.SEARCH,
        ].toSorted(),
      );
      expect(meetsWriteConstraints(buildSlot(status))).toBe(false);
    }
  });

  it("lets a patient book a visit only for themselves, booked, on a slot, and never for a dependent or anyone else", () => {
    const quinnWithHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillFamilyPolicyFor(harper, quinn),
    );

    expect(
      listAllowedInteractions(buildBooking(quinn), quinnWithHarperPolicy),
    ).toContain(AccessPolicyInteraction.CREATE);
    expect(meetsWriteConstraints(buildBooking(quinn))).toBe(true);
    for (const patient of [harper, rowan]) {
      expect(
        listAllowedInteractions(buildBooking(patient), quinnWithHarperPolicy),
      ).not.toContain(AccessPolicyInteraction.CREATE);
    }
    expect(meetsWriteConstraints(buildBooking(quinn, harper))).toBe(false);
    expect(meetsWriteConstraints(buildBooking())).toBe(false);
    expect(
      meetsWriteConstraints({ ...buildBooking(quinn), slot: undefined }),
    ).toBe(false);
  });

  it.each(
    Object.values(APPOINTMENT_STATUS).filter(
      (status) => status !== APPOINTMENT_STATUS.BOOKED,
    ),
  )("refuses a visit a patient creates as %s", (status) => {
    expect(meetsWriteConstraints({ ...buildBooking(quinn), status })).toBe(
      false,
    );
  });

  it("lets an account create a family care request only while it waits for the clinic, never one already approved", () => {
    expect(listWriteConstraints(RESOURCE_TYPE.CONSENT)).not.toEqual([]);
    expect(
      meetsWriteConstraints(buildRequest(quinn, CONSENT_STATUS.PROPOSED)),
    ).toBe(true);
    for (const status of [
      CONSENT_STATUS.ACTIVE,
      CONSENT_STATUS.DRAFT,
      CONSENT_STATUS.INACTIVE,
      CONSENT_STATUS.REJECTED,
    ]) {
      expect(meetsWriteConstraints(buildRequest(quinn, status))).toBe(false);
    }
  });

  it.each([
    {
      field: "policy",
      fields: { policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }] },
    },
    {
      field: "sourceAttachment",
      fields: { sourceAttachment: { title: "Birth certificate" } },
    },
    {
      field: "sourceReference",
      fields: { sourceReference: { display: "Court order" } },
    },
    {
      field: "identifier",
      fields: {
        identifier: [
          {
            system: "https://clinic.example-medplum.test/consents",
            value: "synthetic-approval",
          },
        ],
      },
    },
  ])(
    "refuses a family care request that already records the clinic's $field",
    ({ fields }) => {
      expect(
        meetsWriteConstraints({
          ...buildRequest(quinn, CONSENT_STATUS.PROPOSED),
          ...fields,
        }),
      ).toBe(false);
    },
  );

  it("refuses a family care request that already sets when access ends", () => {
    const request = buildRequest(quinn, CONSENT_STATUS.PROPOSED);

    expect(
      meetsWriteConstraints({
        ...request,
        provision: { ...request.provision, period: { end: "2027-01-01" } },
      }),
    ).toBe(false);
  });

  it("refuses a family care request that names a second actor, so no account can put a request on another patient's page", () => {
    const request = buildRequest(quinn, CONSENT_STATUS.PROPOSED);

    expect(
      meetsWriteConstraints({
        ...request,
        provision: {
          ...request.provision,
          actor: [
            ...(request.provision?.actor ?? []),
            {
              role: { coding: [FAMILY_ROLE.PARENT] },
              reference: createReference(harper),
            },
          ],
        },
      }),
    ).toBe(false);
  });

  it("refuses a family care request about a patient already in the project, rather than the person the request itself describes", () => {
    expect(
      meetsWriteConstraints({
        ...buildRequest(quinn, CONSENT_STATUS.PROPOSED),
        patient: createReference(rowan),
      }),
    ).toBe(false);
  });

  it("refuses a family care request with a nested provision, which could name another actor", () => {
    const request = buildRequest(quinn, CONSENT_STATUS.PROPOSED);

    expect(
      meetsWriteConstraints({
        ...request,
        provision: {
          ...request.provision,
          provision: [
            {
              type: CONSENT_PROVISION_TYPE.PERMIT,
              actor: [
                {
                  role: { coding: [FAMILY_ROLE.PARENT] },
                  reference: createReference(harper),
                },
              ],
            },
          ],
        },
      }),
    ).toBe(false);
  });

  it.each(OTHER_CONSENT_SCOPES)(
    "never lets an account search a consent of the scope $display that names it as actor, since only family care requests and the clinic's answers are its to see",
    (scope) => {
      const quinnWithHarperPolicy = combinePolicies(
        fillPolicyFor(quinn),
        fillFamilyPolicyFor(harper, quinn),
      );

      expect(
        listAllowedInteractions(
          {
            ...buildRequest(quinn, CONSENT_STATUS.ACTIVE),
            scope: { coding: [scope] },
            patient: createReference(harper),
            contained: undefined,
          },
          quinnWithHarperPolicy,
        ),
      ).toEqual([]);
    },
  );

  it.each([
    {
      field: "provision.type",
      changes: (request: Consent): Consent => ({
        ...request,
        provision: {
          ...request.provision,
          type: CONSENT_PROVISION_TYPE.DENY,
        },
      }),
    },
    {
      field: "provision.data",
      changes: (request: Consent): Consent => ({
        ...request,
        provision: {
          ...request.provision,
          data: [{ meaning: "related", reference: createReference(harper) }],
        },
      }),
    },
    {
      field: "scope, another one",
      changes: (request: Consent): Consent => ({
        ...request,
        scope: { coding: [OTHER_CONSENT_SCOPES[1]] },
      }),
    },
    {
      field: "scope, a second coding",
      changes: (request: Consent): Consent => ({
        ...request,
        scope: {
          coding: [CONSENT_CODING.PRIVACY_CONSENT, OTHER_CONSENT_SCOPES[0]],
        },
      }),
    },
    {
      field: "category, a second one",
      changes: (request: Consent): Consent => ({
        ...request,
        category: [
          ...(request.category ?? []),
          { coding: [{ ...CONSENT_CODING.PATIENT_CONSENT, code: "64292-6" }] },
        ],
      }),
    },
    {
      field: "category, another one",
      changes: (request: Consent): Consent => ({
        ...request,
        category: [
          { coding: [{ ...CONSENT_CODING.PATIENT_CONSENT, code: "64292-6" }] },
        ],
      }),
    },
  ])(
    "refuses a family care request that sets its own $field, which the portal never sends",
    ({ changes }) => {
      expect(
        meetsWriteConstraints(
          changes(buildRequest(quinn, CONSENT_STATUS.PROPOSED)),
        ),
      ).toBe(false);
    },
  );

  const restrictedLabels = Object.values(CONFIDENTIALITY);

  const labelRestricted = <Record extends Resource>(
    record: Record,
    label: Coding,
  ) => ({
    ...record,
    meta: { security: [label] },
  });

  describe("with full family access", () => {
    const quinnWithHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillFamilyPolicyFor(harper, quinn),
    );

    it("grants every resource type the portal's policy grants, apart from family care requests and booking", () => {
      expect(
        [
          ...new Set(
            familyAccessPolicy.resource.map(({ resourceType }) => resourceType),
          ),
        ].toSorted(),
      ).toEqual(
        policyResourceTypes
          .filter(
            (resourceType) =>
              resourceType !== RESOURCE_TYPE.CONSENT &&
              !bookingResourceTypes.includes(resourceType),
          )
          .toSorted(),
      );
    });

    it.each(
      patientRecordTypes.flatMap((resourceType) =>
        restrictedLabels.map((label) => ({ resourceType, label })),
      ),
    )(
      "gives no access to the dependent's $resourceType records labeled $label.code, and still gives the account its own",
      ({ resourceType, label }) => {
        expect(
          listAllowedInteractions(
            labelRestricted(
              buildRecordAbout[resourceType](createReference(harper)),
              label,
            ),
            quinnWithHarperPolicy,
          ),
        ).toEqual([]);
        expect(
          listAllowedInteractions(
            labelRestricted(
              buildRecordAbout[resourceType](createReference(quinn)),
              label,
            ),
            quinnWithHarperPolicy,
          ).toSorted(),
        ).toEqual(listOwnRecordInteractions(resourceType));
      },
    );
  });

  describe("with limited family access", () => {
    const quinnWithLimitedHarperPolicy = combinePolicies(
      fillPolicyFor(quinn),
      fillPolicy(limitedFamilyAccessPolicy as AccessPolicy, harper, quinn),
    );

    const limitedRecordTypes = [RESOURCE_TYPE.APPOINTMENT, RESOURCE_TYPE.LIST];

    it("lets an account search the dependent's Patient", () => {
      expect(
        listAllowedInteractions(harper, quinnWithLimitedHarperPolicy),
      ).toEqual([AccessPolicyInteraction.SEARCH]);
    });

    it.each(limitedRecordTypes)(
      "lets an account search the dependent's %s records that are not restricted, and not the restricted ones",
      (resourceType) => {
        const record = buildRecordAbout[resourceType](createReference(harper));

        expect(
          listAllowedInteractions(record, quinnWithLimitedHarperPolicy),
        ).toEqual([AccessPolicyInteraction.SEARCH]);
        for (const label of restrictedLabels) {
          expect(
            listAllowedInteractions(
              labelRestricted(record, label),
              quinnWithLimitedHarperPolicy,
            ),
          ).toEqual([]);
        }
      },
    );

    it.each(restrictedLabels)(
      "still gives the account its own appointments labeled $code",
      (label) => {
        expect(
          listAllowedInteractions(
            labelRestricted(
              buildRecordAbout[RESOURCE_TYPE.APPOINTMENT](
                createReference(quinn),
              ),
              label,
            ),
            quinnWithLimitedHarperPolicy,
          ).toSorted(),
        ).toEqual(listOwnRecordInteractions(RESOURCE_TYPE.APPOINTMENT));
      },
    );

    it.each(
      patientRecordTypes.filter(
        (resourceType) =>
          !limitedRecordTypes.some(
            (limitedRecordType) => limitedRecordType === resourceType,
          ),
      ),
    )("gives no access to the dependent's %s records", (resourceType) => {
      expect(
        listAllowedInteractions(
          buildRecordAbout[resourceType](createReference(harper)),
          quinnWithLimitedHarperPolicy,
        ),
      ).toEqual([]);
    });

    it("gives no access to anyone else's records", () => {
      expect(
        listAllowedInteractions(
          buildRecordAbout[RESOURCE_TYPE.APPOINTMENT](createReference(rowan)),
          quinnWithLimitedHarperPolicy,
        ),
      ).toEqual([]);
      expect(
        listAllowedInteractions(rowan, quinnWithLimitedHarperPolicy),
      ).toEqual([]);
    });
  });
});
