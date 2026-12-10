import type { SearchRequest } from "@medplum/core";
import type {
  AllergyIntoleranceReaction,
  Appointment,
  AppointmentParticipant,
  Bundle,
  BundleEntryRequest,
  BundleEntrySearch,
  CarePlan,
  CarePlanActivityDetail,
  CareTeam,
  CodeableConcept,
  Coding,
  Consent,
  ConsentPolicy,
  ConsentProvision,
  ContactPoint,
  DiagnosticReport,
  ElementDefinitionType,
  Goal,
  HumanName,
  Immunization,
  List,
  Medication,
  MedicationRequest,
  Observation,
  Procedure,
  ProjectMembershipAccessParameter,
  Quantity,
  ResourceType,
  SearchParameter,
  ServiceRequest,
  Slot,
  TimingRepeat,
  User,
} from "@medplum/fhirtypes";

export const RESOURCE_TYPE = {
  ACCESS_POLICY: "AccessPolicy",
  ALLERGY_INTOLERANCE: "AllergyIntolerance",
  APPOINTMENT: "Appointment",
  BUNDLE: "Bundle",
  CARE_PLAN: "CarePlan",
  CARE_TEAM: "CareTeam",
  CONDITION: "Condition",
  CONSENT: "Consent",
  DIAGNOSTIC_REPORT: "DiagnosticReport",
  DOCUMENT_REFERENCE: "DocumentReference",
  GOAL: "Goal",
  HEALTHCARE_SERVICE: "HealthcareService",
  IMMUNIZATION: "Immunization",
  LIST: "List",
  LOCATION: "Location",
  MEDICATION: "Medication",
  MEDICATION_REQUEST: "MedicationRequest",
  OBSERVATION: "Observation",
  ORGANIZATION: "Organization",
  PARAMETERS: "Parameters",
  PATIENT: "Patient",
  PRACTITIONER: "Practitioner",
  PRACTITIONER_ROLE: "PractitionerRole",
  PROCEDURE: "Procedure",
  PROJECT: "Project",
  PROJECT_MEMBERSHIP: "ProjectMembership",
  QUESTIONNAIRE_RESPONSE: "QuestionnaireResponse",
  RELATED_PERSON: "RelatedPerson",
  SCHEDULE: "Schedule",
  SERVICE_REQUEST: "ServiceRequest",
  SLOT: "Slot",
  USER: "User",
} as const satisfies Record<string, ResourceType>;

export const APPOINTMENT_STATUS = {
  ARRIVED: "arrived",
  BOOKED: "booked",
  CANCELLED: "cancelled",
  CHECKED_IN: "checked-in",
  ENTERED_IN_ERROR: "entered-in-error",
  FULFILLED: "fulfilled",
  NO_SHOW: "noshow",
  PENDING: "pending",
  PROPOSED: "proposed",
  WAITLIST: "waitlist",
} as const satisfies Record<string, Appointment["status"]>;

export const APPOINTMENT_PARTICIPANT_STATUS = {
  ACCEPTED: "accepted",
  DECLINED: "declined",
  NEEDS_ACTION: "needs-action",
  TENTATIVE: "tentative",
} as const satisfies Record<string, AppointmentParticipant["status"]>;

export const SLOT_STATUS = {
  BUSY: "busy",
  BUSY_TENTATIVE: "busy-tentative",
  BUSY_UNAVAILABLE: "busy-unavailable",
  ENTERED_IN_ERROR: "entered-in-error",
  FREE: "free",
} as const satisfies Record<string, Slot["status"]>;

export const CARE_PLAN_INTENT = {
  OPTION: "option",
  ORDER: "order",
  PLAN: "plan",
  PROPOSAL: "proposal",
} as const satisfies Record<string, CarePlan["intent"]>;

export const CARE_PLAN_STATUS = {
  ACTIVE: "active",
  COMPLETED: "completed",
  DRAFT: "draft",
  ENTERED_IN_ERROR: "entered-in-error",
  ON_HOLD: "on-hold",
  REVOKED: "revoked",
  UNKNOWN: "unknown",
} as const satisfies Record<string, CarePlan["status"]>;

export const CARE_PLAN_ACTIVITY_STATUS = {
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  ENTERED_IN_ERROR: "entered-in-error",
  IN_PROGRESS: "in-progress",
  NOT_STARTED: "not-started",
  ON_HOLD: "on-hold",
  SCHEDULED: "scheduled",
  STOPPED: "stopped",
  UNKNOWN: "unknown",
} as const satisfies Record<string, CarePlanActivityDetail["status"]>;

export const CARE_PLAN_STATUS_GROUP = {
  CURRENT: [CARE_PLAN_STATUS.ACTIVE, CARE_PLAN_STATUS.ON_HOLD],
  PAST: [
    CARE_PLAN_STATUS.COMPLETED,
    CARE_PLAN_STATUS.REVOKED,
    CARE_PLAN_STATUS.UNKNOWN,
  ],
} as const satisfies Record<string, readonly CarePlan["status"][]>;

export const CARE_TEAM_STATUS = {
  ACTIVE: "active",
  ENTERED_IN_ERROR: "entered-in-error",
  INACTIVE: "inactive",
  PROPOSED: "proposed",
  SUSPENDED: "suspended",
} as const satisfies Record<string, CareTeam["status"]>;

export const CONSENT_STATUS = {
  ACTIVE: "active",
  DRAFT: "draft",
  ENTERED_IN_ERROR: "entered-in-error",
  INACTIVE: "inactive",
  PROPOSED: "proposed",
  REJECTED: "rejected",
} as const satisfies Record<string, Consent["status"]>;

export const CONSENT_PROVISION_TYPE = {
  DENY: "deny",
  PERMIT: "permit",
} as const satisfies Record<string, ConsentProvision["type"]>;

export const DIAGNOSTIC_REPORT_STATUS = {
  AMENDED: "amended",
  APPENDED: "appended",
  CANCELLED: "cancelled",
  CORRECTED: "corrected",
  ENTERED_IN_ERROR: "entered-in-error",
  FINAL: "final",
  PARTIAL: "partial",
  PRELIMINARY: "preliminary",
  REGISTERED: "registered",
  UNKNOWN: "unknown",
} as const satisfies Record<string, DiagnosticReport["status"]>;

export const GOAL_LIFECYCLE_STATUS = {
  ACCEPTED: "accepted",
  ACTIVE: "active",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  ENTERED_IN_ERROR: "entered-in-error",
  ON_HOLD: "on-hold",
  PLANNED: "planned",
  PROPOSED: "proposed",
  REJECTED: "rejected",
} as const satisfies Record<string, Goal["lifecycleStatus"]>;

export const GOAL_ACHIEVEMENT_STATUS = {
  ACHIEVED: "achieved",
  IMPROVING: "improving",
  IN_PROGRESS: "in-progress",
  NO_CHANGE: "no-change",
  NO_PROGRESS: "no-progress",
  NOT_ACHIEVED: "not-achieved",
  NOT_ATTAINABLE: "not-attainable",
  SUSTAINING: "sustaining",
  WORSENING: "worsening",
} as const;

export const IMMUNIZATION_STATUS = {
  COMPLETED: "completed",
  ENTERED_IN_ERROR: "entered-in-error",
  NOT_DONE: "not-done",
} as const satisfies Record<string, Immunization["status"]>;

export const IMMUNIZATION_STATUS_REASON = {
  IMMUNITY: { code: "IMMUNE", display: "immunity" },
  PATIENT_OBJECTION: { code: "PATOBJ", display: "patient objection" },
} as const satisfies Record<string, { code: string; display: string }>;

export const IMMUNIZATION_SUBPOTENT_REASON = {
  COLD_CHAIN_BREAK: { code: "coldchainbreak", display: "Cold Chain Break" },
  MANUFACTURER_RECALL: { code: "recall", display: "Manufacturer Recall" },
  PARTIAL_DOSE: { code: "partial", display: "Partial Dose" },
} as const satisfies Record<string, { code: string; display: string }>;

export const MEDICATION_STATUS = {
  ENTERED_IN_ERROR: "entered-in-error",
} as const satisfies Record<string, Medication["status"]>;

export const MEDICATION_REQUEST_INTENT = {
  FILLER_ORDER: "filler-order",
  INSTANCE_ORDER: "instance-order",
  OPTION: "option",
  ORDER: "order",
  ORIGINAL_ORDER: "original-order",
  PLAN: "plan",
  PROPOSAL: "proposal",
  REFLEX_ORDER: "reflex-order",
} as const satisfies Record<string, MedicationRequest["intent"]>;

export const MEDICATION_REQUEST_STATUS = {
  ACTIVE: "active",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  DRAFT: "draft",
  ENTERED_IN_ERROR: "entered-in-error",
  ON_HOLD: "on-hold",
  STOPPED: "stopped",
  UNKNOWN: "unknown",
} as const satisfies Record<string, MedicationRequest["status"]>;

export const MEDICATION_REQUEST_ELEMENT = {
  DO_NOT_PERFORM: "doNotPerform",
} as const satisfies Record<string, keyof MedicationRequest>;

export const OBSERVATION_STATUS = {
  AMENDED: "amended",
  CANCELLED: "cancelled",
  CORRECTED: "corrected",
  ENTERED_IN_ERROR: "entered-in-error",
  FINAL: "final",
  PRELIMINARY: "preliminary",
  REGISTERED: "registered",
  UNKNOWN: "unknown",
} as const satisfies Record<string, Observation["status"]>;

export const PROCEDURE_STATUS = {
  COMPLETED: "completed",
  ENTERED_IN_ERROR: "entered-in-error",
  IN_PROGRESS: "in-progress",
  NOT_DONE: "not-done",
  ON_HOLD: "on-hold",
  PREPARATION: "preparation",
  STOPPED: "stopped",
  UNKNOWN: "unknown",
} as const satisfies Record<string, Procedure["status"]>;

export const SERVICE_REQUEST_INTENT = {
  DIRECTIVE: "directive",
  FILLER_ORDER: "filler-order",
  INSTANCE_ORDER: "instance-order",
  OPTION: "option",
  ORDER: "order",
  ORIGINAL_ORDER: "original-order",
  PLAN: "plan",
  PROPOSAL: "proposal",
  REFLEX_ORDER: "reflex-order",
} as const satisfies Record<string, ServiceRequest["intent"]>;

export const SERVICE_REQUEST_STATUS = {
  ACTIVE: "active",
  COMPLETED: "completed",
  DRAFT: "draft",
  ENTERED_IN_ERROR: "entered-in-error",
  ON_HOLD: "on-hold",
  REVOKED: "revoked",
  UNKNOWN: "unknown",
} as const satisfies Record<string, ServiceRequest["status"]>;

export const CODE_SYSTEM = {
  ACT_CODE: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
  ACT_REASON: "http://terminology.hl7.org/CodeSystem/v3-ActReason",
  ALLERGY_INTOLERANCE_CLINICAL:
    "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical",
  ALLERGY_INTOLERANCE_VERIFICATION:
    "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
  CONDITION_CLINICAL:
    "http://terminology.hl7.org/CodeSystem/condition-clinical",
  CONDITION_VERIFICATION:
    "http://terminology.hl7.org/CodeSystem/condition-ver-status",
  CONFIDENTIALITY: "http://terminology.hl7.org/CodeSystem/v3-Confidentiality",
  CONSENT_SCOPE: "http://terminology.hl7.org/CodeSystem/consentscope",
  DIAGNOSTIC_SERVICE_SECTION: "http://terminology.hl7.org/CodeSystem/v2-0074",
  GOAL_ACHIEVEMENT: "http://terminology.hl7.org/CodeSystem/goal-achievement",
  IMMUNIZATION_SUBPOTENT_REASON:
    "http://terminology.hl7.org/CodeSystem/immunization-subpotent-reason",
  LOINC: "http://loinc.org",
  OBSERVATION_CATEGORY:
    "http://terminology.hl7.org/CodeSystem/observation-category",
  OBSERVATION_INTERPRETATION:
    "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
  OBSERVATION_INTERPRETATION_VERSION_TWO:
    "http://terminology.hl7.org/CodeSystem/v2-0078",
  ROLE_CODE: "http://terminology.hl7.org/CodeSystem/v3-RoleCode",
  SNOMED_CLINICAL_TERMS: "http://snomed.info/sct",
  TIMING_ABBREVIATION:
    "http://terminology.hl7.org/CodeSystem/v3-GTSAbbreviation",
  UNIFIED_CODE_FOR_UNITS_OF_MEASURE: "http://unitsofmeasure.org",
} as const;

export const CONSENT_CODING = {
  OPT_IN: { system: CODE_SYSTEM.ACT_CODE, code: "OPTIN", display: "opt-in" },
  PATIENT_CONSENT: {
    system: CODE_SYSTEM.LOINC,
    code: "59284-0",
    display: "Patient Consent",
  },
  PRIVACY_CONSENT: {
    system: CODE_SYSTEM.CONSENT_SCOPE,
    code: "patient-privacy",
    display: "Privacy Consent",
  },
} as const satisfies Record<string, Coding>;

export const FAMILY_ROLE = {
  CHILD: { system: CODE_SYSTEM.ROLE_CODE, code: "CHILD", display: "child" },
  PARENT: { system: CODE_SYSTEM.ROLE_CODE, code: "PRN", display: "parent" },
  SIGNIFICANT_OTHER: {
    system: CODE_SYSTEM.ROLE_CODE,
    code: "SIGOTHR",
    display: "significant other",
  },
} as const satisfies Record<string, Coding>;

export const ANOTHER_ADULT_ROLE = {
  text: "Another adult",
} as const satisfies CodeableConcept;

export const CONFIDENTIALITY = {
  RESTRICTED: {
    system: CODE_SYSTEM.CONFIDENTIALITY,
    code: "R",
    display: "restricted",
  },
  VERY_RESTRICTED: {
    system: CODE_SYSTEM.CONFIDENTIALITY,
    code: "V",
    display: "very restricted",
  },
} as const satisfies Record<string, Coding>;

const PORTAL_ACCESS_POLICY_BASE =
  "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/core";

export const FAMILY_ACCESS_POLICY = {
  FULL: `${PORTAL_ACCESS_POLICY_BASE}/family-access-policy.json`,
  LIMITED: `${PORTAL_ACCESS_POLICY_BASE}/limited-family-access-policy.json`,
} as const satisfies Record<string, NonNullable<ConsentPolicy["uri"]>>;

export const CODE_SYSTEM_CONCEPT_PROPERTY = {
  NOT_SELECTABLE: "notSelectable",
  STATUS: "status",
} as const;

export const OBSERVATION_INTERPRETATION = {
  ABNORMAL: { code: "A", display: "Abnormal" },
  ABOVE_HIGH_THRESHOLD: { code: "HX", display: "Above high threshold" },
  ANTI_COMPLEMENTARY_SUBSTANCES_PRESENT: {
    code: "AC",
    display: "Anti-complementary substances present",
  },
  BELOW_LOW_THRESHOLD: { code: "LX", display: "Below low threshold" },
  BETTER: { code: "B", display: "Better" },
  CARRIER: { code: "CAR", display: "Carrier" },
  CRITICAL_ABNORMAL: { code: "AA", display: "Critical abnormal" },
  CRITICAL_HIGH: { code: "HH", display: "Critical high" },
  CRITICAL_LOW: { code: "LL", display: "Critical low" },
  CYTOTOXIC_SUBSTANCE_PRESENT: {
    code: "TOX",
    display: "Cytotoxic substance present",
  },
  DEPRECATED_CARRIER: { code: "Carrier", display: "Carrier" },
  DEPRECATED_SIGNIFICANTLY_HIGH: { code: "H>", display: "Significantly high" },
  DEPRECATED_SIGNIFICANTLY_LOW: { code: "L<", display: "Significantly low" },
  DETECTED: { code: "DET", display: "Detected" },
  EQUIVOCAL: { code: "E", display: "Equivocal" },
  EXPECTED: { code: "EXP", display: "Expected" },
  HIGH: { code: "H", display: "High" },
  HOLD_FOR_MEDICAL_REVIEW: { code: "HM", display: "Hold for Medical Review" },
  INDETERMINATE: { code: "IND", display: "Indeterminate" },
  INSUFFICIENT_EVIDENCE: { code: "IE", display: "Insufficient evidence" },
  INTERMEDIATE: { code: "I", display: "Intermediate" },
  LOW: { code: "L", display: "Low" },
  MODERATELY_SUSCEPTIBLE: { code: "MS", display: "Moderately susceptible" },
  NEGATIVE: { code: "NEG", display: "Negative" },
  NO_CLSI_DEFINED_BREAKPOINT: {
    code: "NCL",
    display: "No CLSI defined breakpoint",
  },
  NON_REACTIVE: { code: "NR", display: "Non-reactive" },
  NON_SUSCEPTIBLE: { code: "NS", display: "Non-susceptible" },
  NORMAL: { code: "N", display: "Normal" },
  NOT_DETECTED: { code: "ND", display: "Not detected" },
  OFF_SCALE_HIGH: { code: ">", display: "Off scale high" },
  OFF_SCALE_LOW: { code: "<", display: "Off scale low" },
  OUTSIDE_THRESHOLD: { code: "EX", display: "Outside threshold" },
  POSITIVE: { code: "POS", display: "Positive" },
  QUALIFIERS_IN_SEPARATE_SEGMENTS: {
    code: "OBX",
    display: "Interpretation qualifiers in separate OBX segments",
  },
  QUALITY_CONTROL_FAILURE: { code: "QCF", display: "Quality control failure" },
  REACTIVE: { code: "RR", display: "Reactive" },
  RESISTANT: { code: "R", display: "Resistant" },
  SIGNIFICANT_CHANGE_DOWN: { code: "D", display: "Significant change down" },
  SIGNIFICANT_CHANGE_UP: { code: "U", display: "Significant change up" },
  SIGNIFICANTLY_HIGH: { code: "HU", display: "Significantly high" },
  SIGNIFICANTLY_LOW: { code: "LU", display: "Significantly low" },
  SUSCEPTIBLE: { code: "S", display: "Susceptible" },
  SUSCEPTIBLE_DOSE_DEPENDENT: {
    code: "SDD",
    display: "Susceptible-dose dependent",
  },
  SYNERGY_RESISTANT: { code: "SYN-R", display: "Synergy - resistant" },
  SYNERGY_SUSCEPTIBLE: { code: "SYN-S", display: "Synergy - susceptible" },
  UNEXPECTED: { code: "UNE", display: "Unexpected" },
  VERY_SUSCEPTIBLE: { code: "VS", display: "Very susceptible" },
  WEAKLY_REACTIVE: { code: "WR", display: "Weakly reactive" },
  WORSE: { code: "W", display: "Worse" },
} as const satisfies Record<string, { code: string; display: string }>;

export const OBSERVATION_INTERPRETATION_VERSION_TWO = {
  NO_RANGE_DEFINED: {
    code: "null",
    display: "No range defined, or normal ranges don't apply",
  },
} as const satisfies Record<string, { code: string; display: string }>;

export const OBSERVATION_CATEGORY = {
  LABORATORY: "laboratory",
  VITAL_SIGNS: "vital-signs",
} as const;

export const DIAGNOSTIC_REPORT_KIND = {
  IMAGING: "imaging",
  LABORATORY: "laboratory",
  OTHER: "other",
} as const;

export const LABORATORY_SERVICE_SECTION = {
  BLOOD_BANK: "BLB",
  BLOOD_GASES: "BG",
  CHEMISTRY: "CH",
  CYTOGENETICS: "CG",
  CYTOPATHOLOGY: "CP",
  GENETICS: "GE",
  HEMATOLOGY: "HM",
  IMMUNOLOGY: "IMM",
  LABORATORY: "LAB",
  MICROBIOLOGY: "MB",
  MYCOBACTERIOLOGY: "MCB",
  MYCOLOGY: "MYC",
  OUTSIDE_LABORATORY: "OSL",
  PARASITOLOGY: "PAR",
  PATHOLOGY: "PAT",
  SEROLOGY: "SR",
  SURGICAL_PATHOLOGY: "SP",
  TOXICOLOGY: "TX",
  URINALYSIS: "URN",
  VIROLOGY: "VR",
} as const;

export const IMAGING_SERVICE_SECTION = {
  CARDIAC_ULTRASOUND: "CUS",
  CINERADIOGRAPH: "XRC",
  COMPUTERIZED_AXIAL_TOMOGRAPHY: "CT",
  DIAGNOSTIC_IMAGING: "IMG",
  NUCLEAR_MAGNETIC_RESONANCE: "NMR",
  NUCLEAR_MEDICINE_SCAN: "NMS",
  OBSTETRIC_ULTRASOUND: "OUS",
  RADIOGRAPH: "RX",
  RADIOLOGY: "RAD",
  RADIOLOGY_ULTRASOUND: "RUS",
  VASCULAR_ULTRASOUND: "VUS",
} as const;

export const DIAGNOSTIC_REPORT_NOTE_CATEGORY = {
  CARDIOLOGY: "LP29708-2",
  PATHOLOGY: "LP7839-6",
  RADIOLOGY: "LP29684-5",
} as const;

const SEARCH_TOKEN_SEPARATOR = "|";

export const formatSearchToken = (system: string, code: string): string =>
  `${system}${SEARCH_TOKEN_SEPARATOR}${code}`;

const formatSearchTokens = (system: string, codes: string[]): string[] =>
  codes.map((code) => formatSearchToken(system, code));

export const DIAGNOSTIC_REPORT_CATEGORY = {
  IMAGING: [
    ...formatSearchTokens(
      CODE_SYSTEM.DIAGNOSTIC_SERVICE_SECTION,
      Object.values(IMAGING_SERVICE_SECTION),
    ),
    ...formatSearchTokens(CODE_SYSTEM.LOINC, [
      DIAGNOSTIC_REPORT_NOTE_CATEGORY.RADIOLOGY,
    ]),
  ],
  LABORATORY: [
    ...formatSearchTokens(
      CODE_SYSTEM.DIAGNOSTIC_SERVICE_SECTION,
      Object.values(LABORATORY_SERVICE_SECTION),
    ),
    ...formatSearchTokens(CODE_SYSTEM.LOINC, [
      DIAGNOSTIC_REPORT_NOTE_CATEGORY.PATHOLOGY,
    ]),
  ],
} as const;

export const CONDITION_CLINICAL_STATUS = {
  ACTIVE: "active",
  INACTIVE: "inactive",
  RECURRENCE: "recurrence",
  RELAPSE: "relapse",
  REMISSION: "remission",
  RESOLVED: "resolved",
} as const;

export const CONDITION_VERIFICATION_STATUS = {
  CONFIRMED: "confirmed",
  DIFFERENTIAL: "differential",
  ENTERED_IN_ERROR: "entered-in-error",
  PROVISIONAL: "provisional",
  REFUTED: "refuted",
  UNCONFIRMED: "unconfirmed",
} as const;

export const ALLERGY_INTOLERANCE_CLINICAL_STATUS = {
  ACTIVE: "active",
  INACTIVE: "inactive",
  RESOLVED: "resolved",
} as const;

export const ALLERGY_INTOLERANCE_VERIFICATION_STATUS = {
  CONFIRMED: "confirmed",
  ENTERED_IN_ERROR: "entered-in-error",
  REFUTED: "refuted",
  UNCONFIRMED: "unconfirmed",
} as const;

export const ALLERGY_INTOLERANCE_REACTION_SEVERITY = {
  MILD: "mild",
  MODERATE: "moderate",
  SEVERE: "severe",
} as const satisfies Record<string, AllergyIntoleranceReaction["severity"]>;

export const HUMAN_NAME_USE = {
  ANONYMOUS: "anonymous",
  MAIDEN: "maiden",
  NICKNAME: "nickname",
  OFFICIAL: "official",
  OLD: "old",
  TEMPORARY: "temp",
  USUAL: "usual",
} as const satisfies Record<string, HumanName["use"]>;

export const SEARCH_PARAMETER = {
  ACTIVE: "active",
  ACTOR: "actor",
  AUTHORED: "authored",
  AUTHORED_ON: "authoredon",
  CATEGORY: "category",
  CLINICAL_STATUS: "clinical-status",
  CODE: "code",
  DATE: "date",
  EMAIL: "email",
  ID: "_id",
  IDENTIFIER: "identifier",
  INTENT: "intent",
  ITEM: "item",
  LAST_UPDATED: "_lastUpdated",
  LIFECYCLE_STATUS: "lifecycle-status",
  LOCATION: "location",
  MEDICATION: "medication",
  NAME: "name",
  ORGANIZATION: "organization",
  PATIENT: "patient",
  PROFILE: "profile",
  PROJECT: "project",
  RECORDED_DATE: "recorded-date",
  SCOPE: "scope",
  SOURCE: "_source",
  START_DATE: "start-date",
  STATUS: "status",
  SUBJECT: "subject",
  VACCINE_CODE: "vaccine-code",
  VERIFICATION_STATUS: "verification-status",
} as const;

export const SEARCH_PARAMETER_TYPE = {
  DATE: "date",
} as const satisfies Record<string, SearchParameter["type"]>;

export const ELEMENT_TYPE = {
  CODE: "code",
} as const satisfies Record<string, ElementDefinitionType["code"]>;

export const TIMING_PERIOD_UNIT = {
  DAY: "d",
  HOUR: "h",
  MINUTE: "min",
  MONTH: "mo",
  SECOND: "s",
  WEEK: "wk",
  YEAR: "a",
} as const satisfies Record<string, TimingRepeat["periodUnit"]>;

export const TIMING_ABBREVIATION = {
  AT_BEDTIME: "BED",
  EVERY_AFTERNOON: "PM",
  EVERY_MORNING: "AM",
} as const;

export const TIMING_DAY_OF_WEEK = {
  MONDAY: "mon",
  WEDNESDAY: "wed",
} as const satisfies Record<
  string,
  NonNullable<TimingRepeat["dayOfWeek"]>[number]
>;

export const TIMING_EVENT = {
  AFTER_BREAKFAST: "PCM",
  AFTER_DINNER: "PCV",
  AFTER_LUNCH: "PCD",
  AFTER_MEAL: "PC",
  AFTER_SLEEP: "PHS",
  AFTERNOON: "AFT",
  AFTERNOON_EARLY: "AFT.early",
  AFTERNOON_LATE: "AFT.late",
  BEFORE_BREAKFAST: "ACM",
  BEFORE_DINNER: "ACV",
  BEFORE_LUNCH: "ACD",
  BEFORE_MEAL: "AC",
  BEFORE_SLEEP: "HS",
  EVENING: "EVE",
  EVENING_EARLY: "EVE.early",
  EVENING_LATE: "EVE.late",
  MEAL: "C",
  MEAL_BREAKFAST: "CM",
  MEAL_DINNER: "CV",
  MEAL_LUNCH: "CD",
  MORNING: "MORN",
  MORNING_EARLY: "MORN.early",
  MORNING_LATE: "MORN.late",
  NIGHT: "NIGHT",
  NOON: "NOON",
  WAKE: "WAKE",
} as const satisfies Record<string, NonNullable<TimingRepeat["when"]>[number]>;

export const SEARCH_VALUE_SEPARATOR = ",";

export const QUANTITY_COMPARATOR = {
  LESS_THAN: "<",
} as const satisfies Record<string, Quantity["comparator"]>;

export const BUNDLE_LINK_RELATION = {
  NEXT: "next",
} as const;

export const BUNDLE_TYPE = {
  BATCH: "batch",
  SEARCHSET: "searchset",
  TRANSACTION: "transaction",
  TRANSACTION_RESPONSE: "transaction-response",
} as const satisfies Record<string, Bundle["type"]>;

export const BUNDLE_REQUEST_METHOD = {
  GET: "GET",
  PUT: "PUT",
} as const satisfies Record<string, BundleEntryRequest["method"]>;

export const LIST_STATUS = {
  CURRENT: "current",
  ENTERED_IN_ERROR: "entered-in-error",
  RETIRED: "retired",
} as const satisfies Record<string, List["status"]>;

export const LIST_MODE = {
  CHANGES: "changes",
  SNAPSHOT: "snapshot",
  WORKING: "working",
} as const satisfies Record<string, List["mode"]>;

export const CONTACT_POINT_SYSTEM = {
  EMAIL: "email",
  PHONE: "phone",
} as const satisfies Record<string, ContactPoint["system"]>;

export const IDENTIFIER_SYSTEM = {
  URI: "urn:ietf:rfc:3986",
} as const;

export const SEARCH_ENTRY_MODE = {
  INCLUDE: "include",
  MATCH: "match",
} as const satisfies Record<string, NonNullable<BundleEntrySearch["mode"]>>;

export const ACCESS_POLICY_PARAMETER = {
  PATIENT: "patient",
} as const satisfies Record<string, ProjectMembershipAccessParameter["name"]>;

export const USER_MULTI_FACTOR_AUTHENTICATION_METHOD = {
  EMAIL: "email",
  TOTP: "totp",
} as const satisfies Record<string, NonNullable<User["mfaMethod"]>[number]>;

export const SCHEDULING_OPERATION = {
  BOOK: "$book",
  FIND: "$find",
} as const;

export const FIND_PARAMETER = {
  COUNT: "_count",
  END: "end",
  SCHEDULE: "schedule",
  SERVICE_TYPE_REFERENCE: "service-type-reference",
  START: "start",
} as const;

export const BOOK_PARAMETER = {
  APPOINTMENT: "appointment",
} as const;

export const CONTAINED_REFERENCE_PREFIX = "#";

export const REFERENCE_SEGMENT_SEPARATOR = "/";

export const REFERENCE_HISTORY_SEGMENT = "_history";

export const PATIENT_RECORD_SEARCHES = [
  {
    resourceType: RESOURCE_TYPE.ALLERGY_INTOLERANCE,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.CARE_PLAN,
    patientParameter: SEARCH_PARAMETER.SUBJECT,
  },
  {
    resourceType: RESOURCE_TYPE.CARE_TEAM,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.CONDITION,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.DIAGNOSTIC_REPORT,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.GOAL,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.IMMUNIZATION,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.OBSERVATION,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.PROCEDURE,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
  {
    resourceType: RESOURCE_TYPE.SERVICE_REQUEST,
    patientParameter: SEARCH_PARAMETER.PATIENT,
  },
] as const satisfies readonly {
  patientParameter: string;
  resourceType: ResourceType;
}[];

export const STRUCTURE_DEFINITION_FILES = [
  "fhir/r4/profiles-types.json",
  "fhir/r4/profiles-resources.json",
] as const;

export const SEARCH_TOTAL = {
  ACCURATE: "accurate",
  ESTIMATE: "estimate",
  NONE: "none",
} as const satisfies Record<string, NonNullable<SearchRequest["total"]>>;
