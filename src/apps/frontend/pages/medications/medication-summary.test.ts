import {
  createReference,
  getReferenceString,
  type WithId,
} from "@medplum/core";
import type {
  Dosage,
  Medication,
  MedicationRequest,
  TimingRepeat,
} from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  CODE_SYSTEM,
  CONTAINED_REFERENCE_PREFIX,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  MEDICATION_STATUS,
  REFERENCE_HISTORY_SEGMENT,
  RESOURCE_TYPE,
  TIMING_ABBREVIATION,
  TIMING_DAY_OF_WEEK,
  TIMING_EVENT,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import { removeArrayMethodsFirefox114Lacks } from "../../test-browser-support";
import { oakDermatology, RECEIVED_AT } from "../../test-medplum";
import { showDatesInChicago } from "../../test-time-zone";
import { RecordSourceNames, type MedicationsByReference } from "../../types";
import { summarizeMedicationRequest } from "./medication-summary";

const oakSourceNames = new RecordSourceNames([
  [oakDermatology.address, oakDermatology.name],
]);

const listDosagesOutOfSequence = (): Dosage[] => [
  { text: "Use as needed after that." },
  { sequence: 2, text: "Then once daily for 7 days." },
  { sequence: 1, text: "Twice daily for 7 days." },
];

const summarize = (
  overrides: Partial<MedicationRequest>,
  medications: MedicationsByReference = new Map(),
) =>
  summarizeMedicationRequest(
    {
      resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
      id: "triamcinolone",
      status: MEDICATION_REQUEST_STATUS.ACTIVE,
      intent: MEDICATION_REQUEST_INTENT.ORDER,
      subject: createReference(HomerSimpson),
      ...overrides,
    },
    { medications, nextPosition: null, resources: [] },
    oakSourceNames,
  );

const amlodipine: WithId<Medication> = {
  resourceType: RESOURCE_TYPE.MEDICATION,
  id: "amlodipine",
  code: { text: "Amlodipine 5 mg tablet" },
};

const compoundedPaste: Medication = {
  resourceType: RESOURCE_TYPE.MEDICATION,
  id: "paste",
  ingredient: [
    { itemCodeableConcept: { text: "Hydrocortisone" } },
    { itemReference: { display: "Zinc oxide" } },
    { itemCodeableConcept: { coding: [{ code: "387253001" }] } },
  ],
};

const containing = (medication: Medication) => ({
  contained: [medication],
  medicationReference: {
    reference: `${CONTAINED_REFERENCE_PREFIX}${medication.id}`,
  },
});

describe("summarizeMedicationRequest", () => {
  it.each([
    [
      "its coded name",
      {
        medicationCodeableConcept: {
          coding: [{ display: "Hydrocortisone 1% cream" }],
        },
      },
      "Hydrocortisone 1% cream",
    ],
    [
      "the first coding that has a name, when its code has no text",
      {
        medicationCodeableConcept: {
          coding: [
            { code: "0093-7155-98" },
            { code: "197361", display: "Amlodipine 5 MG Oral Tablet" },
            { code: "308135", display: "Amlodipine 10 MG Oral Tablet" },
          ],
        },
      },
      "Amlodipine 5 MG Oral Tablet",
    ],
    [
      "the name on its reference",
      {
        medicationReference: {
          ...createReference<Medication>({
            resourceType: RESOURCE_TYPE.MEDICATION,
            id: "adapalene",
          }),
          display: "Adapalene 0.1% gel",
        },
      },
      "Adapalene 0.1% gel",
    ],
    [
      "the medicine it contains, when it refers to that medicine",
      {
        contained: [amlodipine],
        medicationReference: {
          reference: `${CONTAINED_REFERENCE_PREFIX}${amlodipine.id}`,
        },
      },
      "Amlodipine 5 mg tablet",
    ],
    [
      "the named ingredients of the medicine it contains, when that medicine has no code",
      containing(compoundedPaste),
      "Hydrocortisone, Zinc oxide",
    ],
    [
      "the code of the medicine it contains, before its ingredients",
      containing({ ...compoundedPaste, code: { text: "Diaper paste" } }),
      "Diaper paste",
    ],
    [
      "a plain word when the medicine it contains was entered in error",
      containing({ ...amlodipine, status: MEDICATION_STATUS.ENTERED_IN_ERROR }),
      "Medication",
    ],
    [
      "a plain word when the medicine it contains has no named code or ingredient",
      containing({
        resourceType: RESOURCE_TYPE.MEDICATION,
        id: "unnamed",
        code: { coding: [{ code: "197361" }] },
        ingredient: [{ itemCodeableConcept: { coding: [{ code: "1" }] } }],
      }),
      "Medication",
    ],
    [
      "a plain word when it contains a medicine it does not refer to",
      {
        contained: [amlodipine],
        medicationReference: {
          reference: `${CONTAINED_REFERENCE_PREFIX}other`,
        },
      },
      "Medication",
    ],
    [
      "a plain word when its codings have no name",
      { medicationCodeableConcept: { coding: [{ code: "197361" }] } },
      "Medication",
    ],
    ["a plain word when it has no name", {}, "Medication"],
  ])("names the medicine by %s", (_, overrides, title) => {
    expect(summarize(overrides).title).toBe(title);
  });

  const amlodipineReference = getReferenceString(amlodipine);
  const amlodipineVersionReference = `${amlodipineReference}/${REFERENCE_HISTORY_SEGMENT}/1`;
  const referenceToAmlodipine = {
    medicationReference: { reference: amlodipineReference },
  };
  const amlodipineAs = (medication: Medication): MedicationsByReference =>
    new Map([[amlodipineReference, medication]]);

  it.each<[string, Partial<MedicationRequest>, MedicationsByReference, string]>(
    [
      [
        "the code of the medicine it refers to",
        referenceToAmlodipine,
        amlodipineAs(amlodipine),
        "Amlodipine 5 mg tablet",
      ],
      [
        "the version of the medicine it refers to, not the medicine's current version",
        { medicationReference: { reference: amlodipineVersionReference } },
        new Map([
          [
            amlodipineReference,
            { ...amlodipine, code: { text: "Amlodipine 10 mg tablet" } },
          ],
          [amlodipineVersionReference, amlodipine],
        ]),
        "Amlodipine 5 mg tablet",
      ],
      [
        "the name on its reference, before the medicine it refers to",
        {
          medicationReference: {
            ...referenceToAmlodipine.medicationReference,
            display: "Amlodipine",
          },
        },
        amlodipineAs(amlodipine),
        "Amlodipine",
      ],
      [
        "the named ingredients of the medicine it refers to, when that medicine has no code",
        referenceToAmlodipine,
        amlodipineAs(compoundedPaste),
        "Hydrocortisone, Zinc oxide",
      ],
      [
        "the code of the medicine it refers to, before its ingredients",
        referenceToAmlodipine,
        amlodipineAs({ ...compoundedPaste, code: { text: "Diaper paste" } }),
        "Diaper paste",
      ],
      [
        "a plain word when Medplum did not send the medicine it refers to",
        referenceToAmlodipine,
        new Map(),
        "Medication",
      ],
      [
        "a plain word when the medicine it refers to was entered in error",
        referenceToAmlodipine,
        amlodipineAs({
          ...amlodipine,
          status: MEDICATION_STATUS.ENTERED_IN_ERROR,
        }),
        "Medication",
      ],
      [
        "a plain word when the medicine it refers to has no named code or ingredient",
        referenceToAmlodipine,
        amlodipineAs({
          resourceType: RESOURCE_TYPE.MEDICATION,
          code: { coding: [{ code: "197361" }] },
          ingredient: [{ itemCodeableConcept: { coding: [{ code: "1" }] } }],
        }),
        "Medication",
      ],
    ],
  )("names the medicine by %s", (_, overrides, medications, title) => {
    expect(summarize(overrides, medications).title).toBe(title);
  });

  it("prefers the instructions written for the patient, then the clinic's text, then its coded parts, with one line for each dosage", () => {
    expect(
      summarize({
        dosageInstruction: [
          {
            text: "Apply BID",
            patientInstruction: "Apply a thin layer twice a day.",
          },
          { text: "Then once a day for 7 days." },
          {
            timing: {
              repeat: {
                frequency: 2,
                period: 1,
                periodUnit: TIMING_PERIOD_UNIT.DAY,
              },
            },
          },
          { doseAndRate: [{ doseQuantity: { value: 1 } }] },
        ],
      }).instructions,
    ).toEqual([
      "Apply a thin layer twice a day.",
      "Then once a day for 7 days.",
      "2 times per day",
      "Dose: 1",
    ]);
  });

  it.each<[string, Dosage, string]>([
    [
      "by its dose and how often, as Synthea codes them",
      {
        sequence: 1,
        asNeededBoolean: false,
        timing: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
        doseAndRate: [{ doseQuantity: { value: 1 } }],
      },
      "Dose: 1 · Daily",
    ],
    [
      "by its dose with its unit, how often and the reason to take it as needed",
      {
        timing: {
          repeat: {
            frequency: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
        asNeededCodeableConcept: { text: "shortness of breath" },
        doseAndRate: [{ doseQuantity: { value: 2, unit: "puff" } }],
      },
      "As needed for shortness of breath · Dose: 2 puff · At most 2 times per day",
    ],
    [
      "as needed, when that is all it says",
      { asNeededBoolean: true },
      "As needed",
    ],
    [
      "as needed, when the reason's code has no name",
      { asNeededCodeableConcept: { coding: [{ code: "267036007" }] } },
      "As needed",
    ],
    [
      "by its range of doses",
      {
        doseAndRate: [
          {
            doseRange: {
              low: { value: 1, unit: "tablet" },
              high: { value: 2, unit: "tablet" },
            },
          },
        ],
      },
      "Dose: 1 - 2 tablet",
    ],
    [
      "by the first entry that gives a dose",
      {
        doseAndRate: [
          { rateQuantity: { value: 5, unit: "mL/h" } },
          { doseQuantity: { value: 10, unit: "mg" } },
          { doseQuantity: { value: 20, unit: "mg" } },
        ],
      },
      "Dose: 10 mg",
    ],
    [
      "by its timing's code, when the timing has only a code",
      { timing: { code: { text: "Twice a day" } } },
      "Twice a day",
    ],
    [
      "by the name of its timing's code, when the code has no text",
      {
        timing: { code: { coding: [{ code: "2XD", display: "Twice a day" }] } },
      },
      "Twice a day",
    ],
    [
      "by its timing code's text, when the timing also has a repeat",
      {
        timing: {
          code: { text: "Every morning before breakfast" },
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
      },
      "Every morning before breakfast",
    ],
    [
      "by its timing's repeat, when the timing's code has no text",
      {
        timing: {
          code: { coding: [{ code: "BID", display: "BID" }] },
          repeat: {
            frequency: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
      },
      "2 times per day",
    ],
    [
      "by the clinic's text alone, when it also has coded parts",
      {
        text: "Take 1 tablet by mouth daily.",
        timing: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
        doseAndRate: [{ doseQuantity: { value: 1, unit: "tablet" } }],
      },
      "Take 1 tablet by mouth daily.",
    ],
    [
      "by how it is taken: its method, its route and where",
      {
        method: { coding: [{ display: "Apply" }] },
        route: { coding: [{ display: "Topical route" }] },
        site: { text: "Left forearm" },
      },
      "Apply · Topical route · Where: Left forearm",
    ],
    [
      "by each of its additional instructions, last",
      {
        doseAndRate: [{ doseQuantity: { value: 1, unit: "tablet" } }],
        additionalInstruction: [
          { text: "Take with food" },
          { coding: [{ display: "Avoid sunlight" }] },
          { coding: [{ code: "311504000" }] },
        ],
      },
      "Dose: 1 tablet · Take with food · Avoid sunlight",
    ],
    [
      "by how long to keep taking it",
      {
        timing: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
            boundsDuration: {
              value: 14,
              unit: "days",
              code: TIMING_PERIOD_UNIT.DAY,
              system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
            },
          },
        },
      },
      "Daily · For 14 days",
    ],
    [
      "by how long to keep taking it, given as a range",
      {
        timing: {
          repeat: {
            boundsRange: {
              low: { value: 7, unit: "days" },
              high: { value: 14, unit: "days" },
            },
          },
        },
      },
      "For 7 to 14 days",
    ],
    [
      "by the days to start and stop taking it",
      {
        timing: {
          repeat: { boundsPeriod: { start: "2026-11-01", end: "2026-11-14" } },
        },
      },
      "November 1, 2026 - November 14, 2026",
    ],
    [
      "by the day to stop taking it, when it has no start",
      { timing: { repeat: { boundsPeriod: { end: "2026-11-14" } } } },
      "Until November 14, 2026",
    ],
    [
      "by the day to start taking it, when it has no end",
      { timing: { repeat: { boundsPeriod: { start: "2026-11-01" } } } },
      "From November 1, 2026",
    ],
    [
      "by the times of day to take it",
      {
        timing: {
          repeat: {
            frequency: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
            when: [TIMING_EVENT.BEFORE_BREAKFAST, TIMING_EVENT.BEFORE_SLEEP],
          },
        },
      },
      "2 times per day · Before breakfast, before sleep",
    ],
    [
      "by the most to take in a day",
      {
        maxDosePerPeriod: {
          numerator: { value: 8, unit: "puffs" },
          denominator: { value: 1, unit: "day" },
        },
      },
      "Up to 8 puffs per day",
    ],
    [
      "by the most to take over several hours",
      {
        maxDosePerPeriod: {
          numerator: { value: 4, unit: "g" },
          denominator: { value: 24, unit: "hours" },
        },
      },
      "Up to 4 g per 24 hours",
    ],
    [
      "by its dose alone, when the most to take is over a length of time with no unit",
      {
        doseAndRate: [{ doseQuantity: { value: 1, unit: "g" } }],
        maxDosePerPeriod: {
          numerator: { value: 4, unit: "g" },
          denominator: { value: 24 },
        },
      },
      "Dose: 1 g",
    ],
    [
      "by the most to take at a time and in total",
      {
        maxDosePerAdministration: { value: 2, unit: "tablets" },
        maxDosePerLifetime: { value: 30, unit: "tablets" },
      },
      "Up to 2 tablets at a time · Up to 30 tablets in total",
    ],
    [
      "taken only as needed, with how often as a limit and not a schedule",
      {
        asNeededCodeableConcept: { text: "pain" },
        timing: {
          repeat: {
            frequency: 1,
            period: 4,
            periodUnit: TIMING_PERIOD_UNIT.HOUR,
          },
        },
      },
      "As needed for pain · At most once per 4 hours",
    ],
    [
      "with every part, in the order a patient reads them",
      {
        asNeededCodeableConcept: { text: "wheezing" },
        method: { coding: [{ display: "Inhale" }] },
        doseAndRate: [{ doseQuantity: { value: 2, unit: "puffs" } }],
        route: { coding: [{ display: "Inhalation" }] },
        site: { text: "Mouth" },
        timing: {
          repeat: {
            frequency: 1,
            period: 4,
            periodUnit: TIMING_PERIOD_UNIT.HOUR,
            when: [TIMING_EVENT.WAKE],
            boundsDuration: {
              value: 7,
              unit: "days",
              code: TIMING_PERIOD_UNIT.DAY,
              system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
            },
          },
        },
        maxDosePerPeriod: {
          numerator: { value: 8, unit: "puffs" },
          denominator: { value: 1, unit: "day" },
        },
        additionalInstruction: [{ text: "Rinse your mouth afterwards" }],
      },
      "As needed for wheezing · Inhale · Dose: 2 puffs · Inhalation · Where: Mouth · At most once per 4 hours · On waking · For 7 days · Up to 8 puffs per day · Rinse your mouth afterwards",
    ],
    [
      "by how long to keep taking it, given only as the shortest course",
      {
        timing: {
          repeat: { boundsRange: { low: { value: 7, unit: "days" } } },
        },
      },
      "For at least 7 days",
    ],
    [
      "by how long to keep taking it, given only as the longest course",
      {
        timing: {
          repeat: { boundsRange: { high: { value: 14, unit: "days" } } },
        },
      },
      "For up to 14 days",
    ],
    [
      "by the clock times to take it",
      { timing: { repeat: { timeOfDay: ["08:00:00", "20:30:00"] } } },
      "At 8:00 AM, at 8:30 PM",
    ],
    [
      "by the clock times to take it once each, after how often",
      {
        timing: {
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
            timeOfDay: ["08:00:00"],
          },
        },
      },
      "Daily · At 8:00 AM",
    ],
    [
      "by a time of day recorded twice, once",
      {
        timing: {
          repeat: {
            when: [
              TIMING_EVENT.BEFORE_BREAKFAST,
              TIMING_EVENT.BEFORE_BREAKFAST,
            ],
          },
        },
      },
      "Before breakfast",
    ],
    [
      "by an additional instruction recorded twice, once",
      {
        additionalInstruction: [
          { text: "Take with food" },
          { coding: [{ display: "Take with food" }] },
        ],
      },
      "Take with food",
    ],
    [
      "taken only as needed, with how often in the clinic's words as a limit and not a schedule",
      {
        asNeededCodeableConcept: { text: "pain" },
        timing: { code: { text: "Twice a day" } },
      },
      "As needed for pain · At most twice a day",
    ],
    [
      "taken only as needed, with how often named only by a coding as a limit and not a schedule",
      {
        asNeededBoolean: true,
        timing: { code: { coding: [{ display: "Every 4 hours" }] } },
      },
      "As needed · At most every 4 hours",
    ],
    [
      "taken only as needed, with how often named by an abbreviation, as written",
      {
        asNeededBoolean: true,
        timing: { code: { coding: [{ display: "BID" }] } },
      },
      "As needed · At most BID",
    ],
    [
      "taken on a schedule a range of times a day, as that range",
      {
        timing: {
          repeat: {
            frequency: 1,
            frequencyMax: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
      },
      "1 to 2 times per day",
    ],
    [
      "taken on a schedule once every range of hours, as that range",
      {
        timing: {
          repeat: {
            frequency: 1,
            period: 4,
            periodMax: 6,
            periodUnit: TIMING_PERIOD_UNIT.HOUR,
          },
        },
      },
      "Once per 4 to 6 hours",
    ],
    [
      "taken on a schedule a range of times on some days of the week, with those days",
      {
        timing: {
          repeat: {
            frequency: 1,
            frequencyMax: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.WEEK,
            dayOfWeek: [
              TIMING_DAY_OF_WEEK.MONDAY,
              TIMING_DAY_OF_WEEK.WEDNESDAY,
            ],
          },
        },
      },
      "1 to 2 times per week on Mon, Wed",
    ],
    [
      "taken only as needed a range of times a day, as a limit of the most times",
      {
        asNeededBoolean: true,
        timing: {
          repeat: {
            frequency: 1,
            frequencyMax: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
      },
      "As needed · At most 2 times per day",
    ],
    [
      "taken only as needed once every range of hours, as a limit of the shortest wait",
      {
        asNeededBoolean: true,
        timing: {
          repeat: {
            frequency: 1,
            period: 4,
            periodMax: 6,
            periodUnit: TIMING_PERIOD_UNIT.HOUR,
          },
        },
      },
      "As needed · At most once per 4 hours",
    ],
    [
      "by the number of doses to take",
      {
        timing: {
          repeat: {
            frequency: 2,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
            count: 10,
          },
        },
      },
      "2 times per day · For 10 doses",
    ],
    [
      "by a range of doses to take",
      { timing: { repeat: { count: 10, countMax: 12 } } },
      "For 10 to 12 doses",
    ],
    [
      "by a single dose to take",
      { timing: { repeat: { count: 1 } } },
      "For 1 dose",
    ],
    [
      "by its limits and how long to take it, when their units are given only as codes",
      {
        timing: {
          repeat: {
            boundsDuration: {
              value: 14,
              code: TIMING_PERIOD_UNIT.DAY,
              system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
            },
          },
        },
        maxDosePerPeriod: {
          numerator: {
            value: 4,
            code: "g",
            system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
          },
          denominator: {
            value: 1,
            code: TIMING_PERIOD_UNIT.DAY,
            system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
          },
        },
        maxDosePerAdministration: {
          value: 1,
          code: "g",
          system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
        },
        maxDosePerLifetime: {
          value: 30,
          code: "g",
          system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
        },
      },
      "For 14 days · Up to 4 g per day · Up to 1 g at a time · Up to 30 g in total",
    ],
    [
      "by the most to take at a time, when its unit is a code that only annotates, without the code's braces",
      {
        maxDosePerAdministration: {
          value: 2,
          code: "{tablet}",
          system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
        },
      },
      "Up to 2 tablet at a time",
    ],
    [
      "by the most to take over several hours, when the hours are given only as a code",
      {
        maxDosePerPeriod: {
          numerator: { value: 4, unit: "g" },
          denominator: {
            value: 24,
            code: TIMING_PERIOD_UNIT.HOUR,
            system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
          },
        },
      },
      "Up to 4 g per 24 hours",
    ],
    [
      "by a range of days to take it, when the days are given only as codes",
      {
        timing: {
          repeat: {
            boundsRange: {
              low: {
                value: 7,
                code: TIMING_PERIOD_UNIT.DAY,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
              high: {
                value: 14,
                code: TIMING_PERIOD_UNIT.DAY,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
            },
          },
        },
      },
      "For 7 to 14 days",
    ],
    [
      "by a range of days to take it from one day, in one unit",
      {
        timing: {
          repeat: {
            boundsRange: {
              low: {
                value: 1,
                code: TIMING_PERIOD_UNIT.DAY,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
              high: {
                value: 14,
                code: TIMING_PERIOD_UNIT.DAY,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
            },
          },
        },
      },
      "For 1 to 14 days",
    ],
    [
      "by a range of how long to take it, when its ends are in different units",
      {
        timing: {
          repeat: {
            boundsRange: {
              low: {
                value: 1,
                code: TIMING_PERIOD_UNIT.WEEK,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
              high: {
                value: 14,
                code: TIMING_PERIOD_UNIT.DAY,
                system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
              },
            },
          },
        },
      },
      "For 1 week to 14 days",
    ],
    [
      "by its dose alone, when the most to take at a time has a unit and no number",
      {
        doseAndRate: [{ doseQuantity: { value: 1, unit: "tablet" } }],
        maxDosePerAdministration: { unit: "tablets" },
      },
      "Dose: 1 tablet",
    ],
    [
      "by its dose alone, when how long to take it has a unit and no number",
      {
        doseAndRate: [{ doseQuantity: { value: 1, unit: "tablet" } }],
        timing: {
          repeat: {
            boundsDuration: {
              unit: "days",
              code: TIMING_PERIOD_UNIT.DAY,
              system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
            },
          },
        },
      },
      "Dose: 1 tablet",
    ],
    [
      "by the longest course, when the shortest has a unit and no number",
      {
        timing: {
          repeat: {
            boundsRange: {
              low: { unit: "days" },
              high: { value: 14, unit: "days" },
            },
          },
        },
      },
      "For up to 14 days",
    ],
    [
      "by its dose alone, when the most to take is over a length of time with a unit and no number",
      {
        doseAndRate: [{ doseQuantity: { value: 1, unit: "g" } }],
        maxDosePerPeriod: {
          numerator: { value: 4, unit: "g" },
          denominator: { unit: "day" },
        },
      },
      "Dose: 1 g",
    ],
    [
      "taken only as needed at bedtime, as that time of day and not as a limit",
      {
        asNeededBoolean: true,
        timing: {
          code: {
            coding: [
              {
                system: CODE_SYSTEM.TIMING_ABBREVIATION,
                code: TIMING_ABBREVIATION.AT_BEDTIME,
                display: "at bedtime",
              },
            ],
          },
        },
      },
      "As needed · at bedtime",
    ],
    [
      "taken only as needed at bedtime, with how often it repeats as a limit",
      {
        asNeededBoolean: true,
        timing: {
          code: {
            coding: [
              {
                system: CODE_SYSTEM.TIMING_ABBREVIATION,
                code: TIMING_ABBREVIATION.AT_BEDTIME,
                display: "at bedtime",
              },
            ],
          },
          repeat: {
            frequency: 1,
            period: 1,
            periodUnit: TIMING_PERIOD_UNIT.DAY,
          },
        },
      },
      "As needed · At most daily",
    ],
    [
      "by its times of day, leaving out a code FHIR does not list",
      {
        timing: {
          repeat: {
            when: [
              "ICM",
              TIMING_EVENT.BEFORE_BREAKFAST,
            ] as TimingRepeat["when"],
          },
        },
      },
      "Before breakfast",
    ],
  ])("words the dosage %s", (_, dosage, instruction) => {
    expect(summarize({ dosageInstruction: [dosage] }).instructions).toEqual([
      instruction,
    ]);
  });

  it.each([
    [TIMING_EVENT.AFTER_BREAKFAST, "After breakfast"],
    [TIMING_EVENT.AFTER_DINNER, "After dinner"],
    [TIMING_EVENT.AFTER_LUNCH, "After lunch"],
    [TIMING_EVENT.AFTER_MEAL, "After a meal"],
    [TIMING_EVENT.AFTER_SLEEP, "After sleep"],
    [TIMING_EVENT.AFTERNOON, "In the afternoon"],
    [TIMING_EVENT.AFTERNOON_EARLY, "Early in the afternoon"],
    [TIMING_EVENT.AFTERNOON_LATE, "Late in the afternoon"],
    [TIMING_EVENT.BEFORE_BREAKFAST, "Before breakfast"],
    [TIMING_EVENT.BEFORE_DINNER, "Before dinner"],
    [TIMING_EVENT.BEFORE_LUNCH, "Before lunch"],
    [TIMING_EVENT.BEFORE_MEAL, "Before a meal"],
    [TIMING_EVENT.BEFORE_SLEEP, "Before sleep"],
    [TIMING_EVENT.EVENING, "In the evening"],
    [TIMING_EVENT.EVENING_EARLY, "Early in the evening"],
    [TIMING_EVENT.EVENING_LATE, "Late in the evening"],
    [TIMING_EVENT.MEAL, "With a meal"],
    [TIMING_EVENT.MEAL_BREAKFAST, "With breakfast"],
    [TIMING_EVENT.MEAL_DINNER, "With dinner"],
    [TIMING_EVENT.MEAL_LUNCH, "With lunch"],
    [TIMING_EVENT.MORNING, "In the morning"],
    [TIMING_EVENT.MORNING_EARLY, "Early in the morning"],
    [TIMING_EVENT.MORNING_LATE, "Late in the morning"],
    [TIMING_EVENT.NIGHT, "At night"],
    [TIMING_EVENT.NOON, "At noon"],
    [TIMING_EVENT.WAKE, "On waking"],
  ])("words the time of day %s as %s", (event, words) => {
    expect(
      summarize({
        dosageInstruction: [{ timing: { repeat: { when: [event] } } }],
      }).instructions,
    ).toEqual([words]);
  });

  it("words the day to stop taking it on the patient's own calendar, when written as a moment in another time zone", () => {
    showDatesInChicago();

    expect(
      summarize({
        dosageInstruction: [
          {
            timing: {
              repeat: { boundsPeriod: { end: "2026-11-15T03:00:00Z" } },
            },
          },
        ],
      }).instructions,
    ).toEqual(["Until November 14, 2026"]);
  });

  it("words the rest of the dosage when how often has a range and a unit FHIR does not list", () => {
    expect(
      summarize({
        dosageInstruction: [
          {
            doseAndRate: [{ doseQuantity: { value: 1, unit: "tablet" } }],
            timing: {
              repeat: {
                frequency: 1,
                period: 4,
                periodMax: 6,
                periodUnit: "fortnight" as TimingRepeat["periodUnit"],
              },
            },
          },
        ],
      }).instructions[0],
    ).toMatch(/^Dose: 1 tablet/);
  });

  it("gives no line for a dosage that only says it is not taken as needed", () => {
    expect(
      summarize({ dosageInstruction: [{ asNeededBoolean: false }] })
        .instructions,
    ).toEqual([]);
  });

  it("lists the dosages in the order their sequence gives, and those with no sequence last", () => {
    expect(
      summarize({ dosageInstruction: listDosagesOutOfSequence() }).instructions,
    ).toEqual([
      "Twice daily for 7 days.",
      "Then once daily for 7 days.",
      "Use as needed after that.",
    ]);
  });

  it("lists the dosages in the order their sequence gives on a browser without the array methods Firefox 114 lacks", () => {
    removeArrayMethodsFirefox114Lacks();

    expect(
      summarize({ dosageInstruction: listDosagesOutOfSequence() }).instructions,
    ).toEqual([
      "Twice daily for 7 days.",
      "Then once daily for 7 days.",
      "Use as needed after that.",
    ]);
  });

  it("leaves the prescription's own dosages in the order the clinic sent them", () => {
    const dosageInstruction = listDosagesOutOfSequence();

    summarize({ dosageInstruction });

    expect(dosageInstruction.map(({ text }) => text)).toEqual([
      "Use as needed after that.",
      "Then once daily for 7 days.",
      "Twice daily for 7 days.",
    ]);
  });

  it.each([
    [MEDICATION_REQUEST_STATUS.ACTIVE, "Active"],
    [MEDICATION_REQUEST_STATUS.ON_HOLD, "On hold"],
  ])("words the status %s as %s", (status, words) => {
    expect(summarize({ status }).status).toBe(words);
  });

  it.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])(
    "marks an order not to take the medicine when doNotPerform is %s: %s",
    (doNotPerform, isDoNotPerform) => {
      expect(summarize({ doNotPerform }).isDoNotPerform).toBe(isDoNotPerform);
    },
  );

  it("leaves the prescriber and the date empty when the prescription has neither", () => {
    expect(summarize({})).toEqual(
      expect.objectContaining({ date: "", prescriber: "" }),
    );
  });
});

describe("where a prescription came from", () => {
  it("names its source and the day the portal received it, in the patient's time zone", () => {
    showDatesInChicago();

    expect(
      summarize({
        meta: { source: oakDermatology.address, lastUpdated: RECEIVED_AT },
      }),
    ).toMatchObject({
      received: "October 28, 2026",
      source: oakDermatology.name,
    });
  });

  it("names no source and no received date when the prescription names neither", () => {
    expect(summarize({})).toMatchObject({ received: "", source: "" });
  });
});
