import {
  getCodeBySystem,
  getReferenceString,
  isDateTimeString,
  type WithId,
} from "@medplum/core";
import type {
  AllergyIntolerance,
  AllergyIntoleranceReaction,
  CodeableConcept,
  Condition,
  Immunization,
  ImmunizationPerformer,
  Observation,
  ObservationComponent,
  Procedure,
  ProcedurePerformer,
} from "@medplum/fhirtypes";

import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  ALLERGY_INTOLERANCE_REACTION_SEVERITY,
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
  CODE_SYSTEM,
  CONDITION_CLINICAL_STATUS,
  CONDITION_VERIFICATION_STATUS,
  IMMUNIZATION_STATUS,
} from "../../constants/fhir";
import type { HealthRecordNote, RecordSourceNames } from "../../types";
import {
  formatMeasurementValue,
  formatRecordDate,
  formatRecordDateTime,
  humanizeCode,
  joinDetails,
  nameAllergyIntolerance,
  nameCodeableConcept,
  summarizeNote,
} from "../../utilities";

export interface HealthRecordReaction {
  description: string;
  details: string;
  manifestation: string;
  notes: HealthRecordNote[];
}

export interface HealthRecordSummary {
  author: string;
  date: string;
  dateTime: string | undefined;
  identifier: string;
  notes: HealthRecordNote[];
  reactions: HealthRecordReaction[];
  received: string;
  source: string;
  status: string;
  statusReasons: string[];
  title: string;
  value: string;
  verification: string;
}

interface ClinicalRecordStatus {
  clinicalStatus: CodeableConcept | undefined;
  clinicalSystem: string;
  endedClinicalCodes: string[];
  refutedCode: string;
  unconfirmedVerificationCodes: string[];
  verificationStatus: CodeableConcept | undefined;
  verificationSystem: string;
}

const MEASUREMENT_NAME_SEPARATOR = ": ";
const MEASUREMENT_PART_SEPARATOR = " / ";
const NAME_SEPARATOR = ", ";
const NOT_GIVEN_STATUS = "Not given";
const RULED_OUT_STATUS = "Ruled out";
const SUBPOTENT_STATUS = "Subpotent dose";
const UNCONFIRMED_STATUS = "Unconfirmed";

const ENDED_CONDITION_CODES: string[] = [
  CONDITION_CLINICAL_STATUS.INACTIVE,
  CONDITION_CLINICAL_STATUS.REMISSION,
  CONDITION_CLINICAL_STATUS.RESOLVED,
];

const UNCONFIRMED_CONDITION_CODES: string[] = [
  CONDITION_VERIFICATION_STATUS.DIFFERENTIAL,
  CONDITION_VERIFICATION_STATUS.PROVISIONAL,
  CONDITION_VERIFICATION_STATUS.UNCONFIRMED,
];

const ENDED_ALLERGY_INTOLERANCE_CODES: string[] = [
  ALLERGY_INTOLERANCE_CLINICAL_STATUS.INACTIVE,
  ALLERGY_INTOLERANCE_CLINICAL_STATUS.RESOLVED,
];

const UNCONFIRMED_ALLERGY_INTOLERANCE_CODES: string[] = [
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS.UNCONFIRMED,
];

const REACTION_SEVERITY_WORDS = {
  [ALLERGY_INTOLERANCE_REACTION_SEVERITY.MILD]: "Mild",
  [ALLERGY_INTOLERANCE_REACTION_SEVERITY.MODERATE]: "Moderate",
  [ALLERGY_INTOLERANCE_REACTION_SEVERITY.SEVERE]: "Severe",
} satisfies Record<NonNullable<AllergyIntoleranceReaction["severity"]>, string>;

const nameManifestations = (manifestations: CodeableConcept[]): string =>
  [...new Set(manifestations.map(nameCodeableConcept).filter(Boolean))].join(
    NAME_SEPARATOR,
  ) || "Reaction";

const summarizeReaction = ({
  description,
  manifestation,
  note,
  onset,
  severity,
}: AllergyIntoleranceReaction): HealthRecordReaction => ({
  description: description ?? "",
  details: joinDetails(
    onset ? `Started ${formatRecordDate(onset)}` : "",
    severity ? REACTION_SEVERITY_WORDS[severity] : "",
  ),
  manifestation: nameManifestations(manifestation),
  notes: note?.map(summarizeNote) ?? [],
});

const namePerformers = (
  performers: (ImmunizationPerformer | ProcedurePerformer)[] = [],
): string =>
  [
    ...new Set(
      performers.flatMap(({ actor }) => (actor.display ? [actor.display] : [])),
    ),
  ].join(NAME_SEPARATOR);

const findPerformedDate = ({
  performedDateTime,
  performedPeriod,
  performedString,
}: Procedure): string | undefined =>
  performedDateTime ??
  performedPeriod?.start ??
  (isDateTimeString(performedString) ? performedString : undefined);

const findOccurrenceDate = ({
  occurrenceDateTime,
  occurrenceString,
}: Immunization): string | undefined =>
  occurrenceDateTime ??
  (isDateTimeString(occurrenceString) ? occurrenceString : undefined);

const findEffectiveDate = ({
  effectiveDateTime,
  effectiveInstant,
  effectivePeriod,
}: Observation): string | undefined =>
  effectiveDateTime ?? effectiveInstant ?? effectivePeriod?.start;

const isNotGiven = ({ status }: Immunization): boolean =>
  status === IMMUNIZATION_STATUS.NOT_DONE;

const isSubpotentDose = ({ isSubpotent, status }: Immunization): boolean =>
  status === IMMUNIZATION_STATUS.COMPLETED && isSubpotent === true;

const describeImmunizationStatus = (immunization: Immunization): string => {
  if (isNotGiven(immunization)) {
    return NOT_GIVEN_STATUS;
  }
  return isSubpotentDose(immunization)
    ? SUBPOTENT_STATUS
    : humanizeCode(immunization.status);
};

const findStatusReasons = (immunization: Immunization): CodeableConcept[] => {
  const { statusReason, subpotentReason = [] } = immunization;
  if (isNotGiven(immunization)) {
    return statusReason ? [statusReason] : [];
  }
  return isSubpotentDose(immunization) ? subpotentReason : [];
};

const nameStatusReasons = (immunization: Immunization): string[] => [
  ...new Set(
    findStatusReasons(immunization).map(nameCodeableConcept).filter(Boolean),
  ),
];

const describePart = (part: ObservationComponent): string => {
  const value = formatMeasurementValue(part);
  const name = nameCodeableConcept(part.code);
  return value && name ? [name, value].join(MEASUREMENT_NAME_SEPARATOR) : value;
};

const formatVitalSignValue = ({
  component: parts = [],
  ...ownMeasurement
}: Observation): string =>
  [formatMeasurementValue(ownMeasurement), ...parts.map(describePart)]
    .filter(Boolean)
    .join(MEASUREMENT_PART_SEPARATOR);

const humanizeStatus = (
  status: CodeableConcept | undefined,
  system: string,
): string => humanizeCode(status && getCodeBySystem(status, system));

const describeClinicalRecordStatus = ({
  clinicalStatus,
  clinicalSystem,
  endedClinicalCodes,
  refutedCode,
  unconfirmedVerificationCodes,
  verificationStatus,
  verificationSystem,
}: ClinicalRecordStatus): string => {
  const verificationCode =
    verificationStatus &&
    getCodeBySystem(verificationStatus, verificationSystem);
  const clinicalCode =
    clinicalStatus && getCodeBySystem(clinicalStatus, clinicalSystem);
  if (verificationCode === refutedCode) {
    return RULED_OUT_STATUS;
  }
  const isUnconfirmed =
    verificationCode !== undefined &&
    unconfirmedVerificationCodes.includes(verificationCode);
  const hasEnded =
    clinicalCode !== undefined && endedClinicalCodes.includes(clinicalCode);
  return isUnconfirmed && !hasEnded
    ? UNCONFIRMED_STATUS
    : humanizeCode(clinicalCode);
};

export const summarizeCondition = (
  condition: WithId<Condition>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => ({
  author: condition.recorder?.display ?? "",
  date: formatRecordDate(condition.recordedDate),
  dateTime: condition.recordedDate,
  identifier: getReferenceString(condition),
  notes: [],
  reactions: [],
  received: formatRecordDateTime(condition.meta?.lastUpdated),
  source: recordSourceNames.findName(condition.meta?.source),
  status: describeClinicalRecordStatus({
    clinicalStatus: condition.clinicalStatus,
    clinicalSystem: CODE_SYSTEM.CONDITION_CLINICAL,
    endedClinicalCodes: ENDED_CONDITION_CODES,
    refutedCode: CONDITION_VERIFICATION_STATUS.REFUTED,
    unconfirmedVerificationCodes: UNCONFIRMED_CONDITION_CODES,
    verificationStatus: condition.verificationStatus,
    verificationSystem: CODE_SYSTEM.CONDITION_VERIFICATION,
  }),
  statusReasons: [],
  title: nameCodeableConcept(condition.code) || "Condition",
  value: "",
  verification: humanizeStatus(
    condition.verificationStatus,
    CODE_SYSTEM.CONDITION_VERIFICATION,
  ),
});

export const summarizeAllergyIntolerance = (
  allergyIntolerance: WithId<AllergyIntolerance>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => ({
  author: allergyIntolerance.recorder?.display ?? "",
  date: formatRecordDate(allergyIntolerance.recordedDate),
  dateTime: allergyIntolerance.recordedDate,
  identifier: getReferenceString(allergyIntolerance),
  notes: allergyIntolerance.note?.map(summarizeNote) ?? [],
  reactions: allergyIntolerance.reaction?.map(summarizeReaction) ?? [],
  received: formatRecordDateTime(allergyIntolerance.meta?.lastUpdated),
  source: recordSourceNames.findName(allergyIntolerance.meta?.source),
  status: describeClinicalRecordStatus({
    clinicalStatus: allergyIntolerance.clinicalStatus,
    clinicalSystem: CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
    endedClinicalCodes: ENDED_ALLERGY_INTOLERANCE_CODES,
    refutedCode: ALLERGY_INTOLERANCE_VERIFICATION_STATUS.REFUTED,
    unconfirmedVerificationCodes: UNCONFIRMED_ALLERGY_INTOLERANCE_CODES,
    verificationStatus: allergyIntolerance.verificationStatus,
    verificationSystem: CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
  }),
  statusReasons: [],
  title: nameAllergyIntolerance(allergyIntolerance),
  value: "",
  verification: humanizeStatus(
    allergyIntolerance.verificationStatus,
    CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
  ),
});

export const summarizeProcedure = (
  procedure: WithId<Procedure>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => {
  const dateTime = findPerformedDate(procedure);
  return {
    author: namePerformers(procedure.performer),
    date: formatRecordDate(dateTime),
    dateTime,
    identifier: getReferenceString(procedure),
    notes: [],
    reactions: [],
    received: formatRecordDateTime(procedure.meta?.lastUpdated),
    source: recordSourceNames.findName(procedure.meta?.source),
    status: humanizeCode(procedure.status),
    statusReasons: [],
    title: nameCodeableConcept(procedure.code) || "Procedure",
    value: "",
    verification: "",
  };
};

export const summarizeImmunization = (
  immunization: WithId<Immunization>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => {
  const dateTime = findOccurrenceDate(immunization);
  return {
    author: namePerformers(immunization.performer),
    date: formatRecordDate(dateTime),
    dateTime,
    identifier: getReferenceString(immunization),
    notes: immunization.note?.map(summarizeNote) ?? [],
    reactions: [],
    received: formatRecordDateTime(immunization.meta?.lastUpdated),
    source: recordSourceNames.findName(immunization.meta?.source),
    status: describeImmunizationStatus(immunization),
    statusReasons: nameStatusReasons(immunization),
    title: nameCodeableConcept(immunization.vaccineCode) || "Immunization",
    value: "",
    verification: "",
  };
};

export const summarizeVitalSign = (
  vitalSign: WithId<Observation>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => {
  const dateTime = findEffectiveDate(vitalSign);
  return {
    author: vitalSign.performer?.[0]?.display ?? "",
    date: formatRecordDate(dateTime),
    dateTime,
    identifier: getReferenceString(vitalSign),
    notes: [],
    reactions: [],
    received: formatRecordDateTime(vitalSign.meta?.lastUpdated),
    source: recordSourceNames.findName(vitalSign.meta?.source),
    status: humanizeCode(vitalSign.status),
    statusReasons: [],
    title: nameCodeableConcept(vitalSign.code) || "Measurement",
    value: formatVitalSignValue(vitalSign),
    verification: "",
  };
};
