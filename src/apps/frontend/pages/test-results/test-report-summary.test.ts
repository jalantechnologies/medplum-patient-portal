import {
  createReference,
  getReferenceString,
  type WithId,
} from "@medplum/core";
import type { DiagnosticReport, Observation } from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  CODE_SYSTEM,
  CONTAINED_REFERENCE_PREFIX,
  DIAGNOSTIC_REPORT_KIND,
  DIAGNOSTIC_REPORT_STATUS,
  OBSERVATION_INTERPRETATION,
  OBSERVATION_INTERPRETATION_VERSION_TWO,
  OBSERVATION_STATUS,
  REFERENCE_HISTORY_SEGMENT,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import { harborLaboratory, RECEIVED_AT } from "../../test-medplum";
import { showDatesInChicago } from "../../test-time-zone";
import { RecordSourceNames, type DiagnosticReportKind } from "../../types";
import { summarizeDiagnosticReport } from "./test-report-summary";

const homer = createReference(HomerSimpson);

const buildResult = (
  id: string,
  overrides: Partial<Observation> = {},
): WithId<Observation> => ({
  resourceType: RESOURCE_TYPE.OBSERVATION,
  id,
  status: OBSERVATION_STATUS.FINAL,
  code: { text: id },
  subject: homer,
  ...overrides,
});

const containedReference = ({ id }: Observation) => ({
  reference: `${CONTAINED_REFERENCE_PREFIX}${id}`,
});

const harborSourceNames = new RecordSourceNames([
  [harborLaboratory.address, harborLaboratory.name],
]);

const summarize = (
  overrides: Partial<DiagnosticReport>,
  sharedResults: WithId<Observation>[] = [],
  kind: DiagnosticReportKind = DIAGNOSTIC_REPORT_KIND.LABORATORY,
) =>
  summarizeDiagnosticReport(kind, harborSourceNames)(
    {
      resourceType: RESOURCE_TYPE.DIAGNOSTIC_REPORT,
      id: "vitamin-d",
      status: DIAGNOSTIC_REPORT_STATUS.FINAL,
      code: { text: "Vitamin D" },
      subject: homer,
      ...overrides,
    },
    {
      nextPosition: null,
      resources: [],
      results: new Map(sharedResults.map((result) => [result.id, result])),
    },
  );

const summarizeOnlyResult = (overrides: Partial<Observation>) => {
  const result = buildResult("result", overrides);
  const [resultSummary] = summarize({ result: [createReference(result)] }, [
    result,
  ]).results;
  return resultSummary;
};

const listTestsByDepth = (report: ReturnType<typeof summarize>) =>
  report.results.map(({ depth, test }) => [depth, test]);

describe("summarizeDiagnosticReport", () => {
  it.each([
    ["its text", { text: "Vitamin D" }, "Vitamin D"],
    [
      "the first coding that has a name, when its code has no text",
      {
        coding: [
          { code: "62292-8" },
          { code: "1989-3", display: "Vitamin D3" },
          { code: "14635-7", display: "Vitamin D2" },
        ],
      },
      "Vitamin D3",
    ],
    [
      "a plain word, when nothing names it",
      { coding: [{ code: "1989-3" }] },
      "Test report",
    ],
  ])("names a report by %s", (_, code, title) => {
    expect(summarize({ code }).title).toBe(title);
  });

  it("dates a report by when it was taken: the time itself, else the start of the period, else its end", () => {
    expect(summarize({ effectiveDateTime: "2026-10-18" }).date).toBe(
      "Collected October 18, 2026",
    );
    expect(
      summarize({
        effectivePeriod: { start: "2026-10-17", end: "2026-10-18" },
      }).date,
    ).toBe("Collected October 17, 2026");
    expect(summarize({ effectivePeriod: { end: "2026-10-18" } }).date).toBe(
      "Collected October 18, 2026",
    );
    expect(summarize({}).date).toBe("");
  });

  it.each([
    [DIAGNOSTIC_REPORT_KIND.LABORATORY, "Collected October 18, 2026"],
    [DIAGNOSTIC_REPORT_KIND.IMAGING, "Performed October 18, 2026"],
    [DIAGNOSTIC_REPORT_KIND.OTHER, "October 18, 2026"],
  ])("words the date of a %s report", (kind, date) => {
    expect(summarize({ effectiveDateTime: "2026-10-18" }, [], kind).date).toBe(
      date,
    );
  });

  it("names the first performer that has a name", () => {
    expect(
      summarize({
        performer: [
          { identifier: { value: "harbor-synthetic-imaging" } },
          { display: "Harbor Synthetic Imaging" },
        ],
      }).performer,
    ).toBe("Harbor Synthetic Imaging");
    expect(summarize({}).performer).toBe("");
  });

  it("words the status and keeps the conclusion as written", () => {
    expect(
      summarize({
        status: DIAGNOSTIC_REPORT_STATUS.PRELIMINARY,
        conclusion: "No acute cardiopulmonary abnormality.",
      }),
    ).toEqual(
      expect.objectContaining({
        conclusion: "No acute cardiopulmonary abnormality.",
        status: "Preliminary",
      }),
    );
  });

  it.each<[string, Partial<DiagnosticReport>, string]>([
    [
      "the coded conclusion in words when the report has no text conclusion",
      {
        conclusionCode: [{ coding: [{ code: "17621005", display: "Normal" }] }],
      },
      "Normal",
    ],
    [
      "a coded conclusion's own text before the name of its coding",
      {
        conclusionCode: [
          {
            text: "No evidence of malignancy",
            coding: [{ code: "373572006", display: "Clinical finding absent" }],
          },
        ],
      },
      "No evidence of malignancy",
    ],
    [
      "the first coding that has a name, for a coded conclusion that carries several codings",
      {
        conclusionCode: [
          {
            coding: [
              { code: "N" },
              { code: "17621005", display: "Normal" },
              { code: "WNL", display: "Within normal limits" },
            ],
          },
        ],
      },
      "Normal",
    ],
    [
      "each of several coded conclusions, in the report's order",
      {
        conclusionCode: [
          { coding: [{ code: "17621005", display: "Normal" }] },
          { text: "No change since the last study" },
        ],
      },
      "Normal, No change since the last study",
    ],
    [
      "only the coded conclusions that have a name",
      {
        conclusionCode: [
          { coding: [{ code: "17621005" }] },
          { coding: [{ code: "263654008", display: "Abnormal" }] },
        ],
      },
      "Abnormal",
    ],
    [
      "the text conclusion alone when the report has both",
      {
        conclusion: "Mild degenerative change of the lumbar spine.",
        conclusionCode: [{ coding: [{ code: "17621005", display: "Normal" }] }],
      },
      "Mild degenerative change of the lumbar spine.",
    ],
    ["no conclusion when the report has none", {}, ""],
  ])("shows %s", (_, overrides, conclusion) => {
    expect(summarize(overrides).conclusion).toBe(conclusion);
  });

  it("lists the results the report points to in its own order, and no others", () => {
    const glucose = buildResult("glucose");
    const sodium = buildResult("sodium");
    const otherReportResult = buildResult("other-report-result");

    expect(
      summarize(
        {
          result: [createReference(sodium), {}, createReference(glucose)],
        },
        [glucose, otherReportResult, sodium],
      ).results.map(({ test }) => test),
    ).toEqual(["sodium", "glucose"]);
  });

  it.each([
    [
      "by the name its reference carries",
      { reference: `${RESOURCE_TYPE.OBSERVATION}/calcium`, display: "Calcium" },
      "Calcium",
    ],
    [
      "as a test, when its reference carries no name",
      { reference: `${RESOURCE_TYPE.OBSERVATION}/calcium` },
      "Test",
    ],
    [
      "kept inside the report, when the report does not hold it",
      { reference: `${CONTAINED_REFERENCE_PREFIX}calcium`, display: "Calcium" },
      "Calcium",
    ],
  ])(
    "lists a result Medplum does not send %s, as not available here",
    (_, missingReference, test) => {
      const glucose = buildResult("glucose");

      expect(
        summarize({ result: [missingReference, createReference(glucose)] }, [
          glucose,
        ]).results.map(({ test: name, value }) => [name, value]),
      ).toEqual([
        [test, "Not available here"],
        ["glucose", "No value"],
      ]);
    },
  );

  it("lists each result of a panel as not available here when Medplum sends none of them", () => {
    const bloodCount = buildResult("blood-count", {
      hasMember: [
        {
          reference: `${RESOURCE_TYPE.OBSERVATION}/hemoglobin`,
          display: "Hemoglobin",
        },
        { reference: `${RESOURCE_TYPE.OBSERVATION}/white-cells` },
      ],
    });

    expect(
      summarize({ result: [createReference(bloodCount)] }, [
        bloodCount,
      ]).results.map(({ depth, test, value }) => [depth, test, value]),
    ).toEqual([
      [0, "blood-count", ""],
      [1, "Hemoglobin", "Not available here"],
      [1, "Test", "Not available here"],
    ]);
  });

  it("lists a result kept elsewhere than Medplum by its name, as not available here", () => {
    const glucose = buildResult("glucose");

    expect(
      summarize(
        {
          result: [
            {
              reference: `https://example.org/fhir/${RESOURCE_TYPE.OBSERVATION}/hemoglobin`,
              display: "Hemoglobin",
            },
            {
              identifier: {
                system: "http://example.org/results",
                value: "potassium-1",
              },
            },
            createReference(glucose),
          ],
        },
        [glucose],
      ).results.map(({ test, value }) => [test, value]),
    ).toEqual([
      ["Hemoglobin", "Not available here"],
      ["Test", "Not available here"],
      ["glucose", "No value"],
    ]);
  });

  it("says whether the report comes as a document", () => {
    expect(
      summarize({
        presentedForm: [
          {
            contentType: "application/pdf",
            url: "https://example.org/report.pdf",
          },
        ],
      }).hasDocument,
    ).toBe(true);
    expect(summarize({}).hasDocument).toBe(false);
  });

  it("finds a result the report points to by one of its versions", () => {
    const glucose = buildResult("glucose");

    expect(
      summarize(
        {
          result: [
            {
              reference: `${getReferenceString(glucose)}/${REFERENCE_HISTORY_SEGMENT}/2`,
            },
          ],
        },
        [glucose],
      ).results.map(({ test }) => test),
    ).toEqual(["glucose"]);
  });

  it("finds a result kept inside the report, and leaves it out when it was entered in error", () => {
    const glucose = buildResult("glucose");
    const mistakenResult = buildResult("calcium", {
      status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
    });

    expect(
      summarize({
        contained: [glucose, mistakenResult],
        result: [
          containedReference(glucose),
          containedReference(mistakenResult),
        ],
      }).results.map(({ test }) => test),
    ).toEqual(["glucose"]);
  });

  it("lists a panel's own results under it, a level deeper, with no value for the panel itself", () => {
    const hemoglobin = buildResult("hemoglobin");
    const neutrophils = buildResult("neutrophils");
    const differential = buildResult("differential", {
      hasMember: [createReference(neutrophils)],
    });
    const bloodCount = buildResult("blood-count", {
      hasMember: [createReference(hemoglobin), createReference(differential)],
    });

    const report = summarize({ result: [createReference(bloodCount)] }, [
      bloodCount,
      differential,
      hemoglobin,
      neutrophils,
    ]);

    expect(listTestsByDepth(report)).toEqual([
      [0, "blood-count"],
      [1, "hemoglobin"],
      [1, "differential"],
      [2, "neutrophils"],
    ]);
    expect(report.results[0].value).toBe("");
  });

  it("lists the results of a panel kept inside the report, and of a shared panel, from where each keeps them", () => {
    const sodium = buildResult("sodium");
    const potassium = buildResult("potassium");
    const sharedPanel = buildResult("shared-panel", {
      contained: [potassium],
      hasMember: [containedReference(potassium)],
    });
    const containedPanel = buildResult("contained-panel", {
      hasMember: [containedReference(sodium), createReference(sharedPanel)],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            contained: [containedPanel, sodium],
            result: [containedReference(containedPanel)],
          },
          [sharedPanel],
        ),
      ),
    ).toEqual([
      [0, "contained-panel"],
      [1, "sodium"],
      [1, "shared-panel"],
      [2, "potassium"],
    ]);
  });

  it.each<[string, (panel: Observation, test: Observation) => Observation[]]>([
    ["after the panel", (panel, test) => [panel, test]],
    ["before the panel", (panel, test) => [test, panel]],
  ])(
    "lists a test the report also lists %s only once, under its panel",
    (_, listInReportOrder) => {
      const hemoglobin = buildResult("hemoglobin");
      const whiteCells = buildResult("white-cells");
      const bloodCount = buildResult("blood-count", {
        hasMember: [createReference(hemoglobin), createReference(whiteCells)],
      });

      expect(
        listTestsByDepth(
          summarize(
            {
              result: listInReportOrder(bloodCount, hemoglobin).map((result) =>
                createReference(result),
              ),
            },
            [bloodCount, hemoglobin, whiteCells],
          ),
        ),
      ).toEqual([
        [0, "blood-count"],
        [1, "hemoglobin"],
        [1, "white-cells"],
      ]);
    },
  );

  it("lists a test once under its panel when the report lists both the test and a smaller panel it belongs to", () => {
    const neutrophils = buildResult("neutrophils");
    const differential = buildResult("differential", {
      hasMember: [createReference(neutrophils)],
    });
    const bloodCount = buildResult("blood-count", {
      hasMember: [createReference(differential)],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            result: [
              createReference(neutrophils),
              createReference(differential),
              createReference(bloodCount),
            ],
          },
          [bloodCount, differential, neutrophils],
        ),
      ),
    ).toEqual([
      [0, "blood-count"],
      [1, "differential"],
      [2, "neutrophils"],
    ]);
  });

  it("lists a test once, two levels down, when the report lists its outer panel but not the panel between them", () => {
    const neutrophils = buildResult("neutrophils");
    const differential = buildResult("differential", {
      hasMember: [createReference(neutrophils)],
    });
    const bloodCount = buildResult("blood-count", {
      hasMember: [createReference(differential)],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            result: [createReference(neutrophils), createReference(bloodCount)],
          },
          [bloodCount, differential, neutrophils],
        ),
      ),
    ).toEqual([
      [0, "blood-count"],
      [1, "differential"],
      [2, "neutrophils"],
    ]);
  });

  it("lists a test once under its panel when the panel names a version of it and the report names it plainly", () => {
    const hemoglobin = buildResult("hemoglobin");
    const bloodCount = buildResult("blood-count", {
      hasMember: [
        {
          reference: `${getReferenceString(hemoglobin)}/${REFERENCE_HISTORY_SEGMENT}/1`,
        },
      ],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            result: [createReference(hemoglobin), createReference(bloodCount)],
          },
          [bloodCount, hemoglobin],
        ),
      ),
    ).toEqual([
      [0, "blood-count"],
      [1, "hemoglobin"],
    ]);
  });

  it.each([
    ["plainly", `${RESOURCE_TYPE.OBSERVATION}/calcium`],
    [
      "by one of its versions",
      `${RESOURCE_TYPE.OBSERVATION}/calcium/${REFERENCE_HISTORY_SEGMENT}/2`,
    ],
  ])(
    "lists a test Medplum does not send once under its panel when the report also lists it and the panel names it %s",
    (_, panelReference) => {
      const metabolicPanel = buildResult("metabolic-panel", {
        hasMember: [{ reference: panelReference, display: "Calcium" }],
      });

      expect(
        listTestsByDepth(
          summarize(
            {
              result: [
                createReference(metabolicPanel),
                {
                  reference: `${RESOURCE_TYPE.OBSERVATION}/calcium`,
                  display: "Calcium",
                },
              ],
            },
            [metabolicPanel],
          ),
        ),
      ).toEqual([
        [0, "metabolic-panel"],
        [1, "Calcium"],
      ]);
    },
  );

  it("lists a test Medplum does not send once, two levels down, when the report lists it before its outer panel", () => {
    const calcium = {
      reference: `${RESOURCE_TYPE.OBSERVATION}/calcium`,
      display: "Calcium",
    };
    const electrolytes = buildResult("electrolytes", { hasMember: [calcium] });
    const metabolicPanel = buildResult("metabolic-panel", {
      hasMember: [createReference(electrolytes)],
    });

    expect(
      listTestsByDepth(
        summarize({ result: [calcium, createReference(metabolicPanel)] }, [
          metabolicPanel,
          electrolytes,
        ]),
      ),
    ).toEqual([
      [0, "metabolic-panel"],
      [1, "electrolytes"],
      [2, "Calcium"],
    ]);
  });

  it("keeps a test Medplum does not send that the report lists on its own when only a panel entered in error names it", () => {
    const calcium = {
      reference: `${RESOURCE_TYPE.OBSERVATION}/calcium`,
      display: "Calcium",
    };
    const mistakenPanel = buildResult("metabolic-panel", {
      status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
      hasMember: [calcium],
    });

    expect(
      listTestsByDepth(
        summarize({ result: [createReference(mistakenPanel), calcium] }, [
          mistakenPanel,
        ]),
      ),
    ).toEqual([[0, "Calcium"]]);
  });

  it("keeps a missing test the report says it keeps inside itself when a shared panel names a missing test of its own by the same name", () => {
    const missingCalcium = {
      reference: `${CONTAINED_REFERENCE_PREFIX}calcium`,
      display: "Calcium",
    };
    const metabolicPanel = buildResult("metabolic-panel", {
      hasMember: [missingCalcium],
    });

    expect(
      listTestsByDepth(
        summarize(
          { result: [createReference(metabolicPanel), missingCalcium] },
          [metabolicPanel],
        ),
      ),
    ).toEqual([
      [0, "metabolic-panel"],
      [1, "Calcium"],
      [0, "Calcium"],
    ]);
  });

  it("keeps a test the report lists on its own when its panel points to a questionnaire response that shares its identifier", () => {
    const hemoglobin = buildResult("hemoglobin");
    const bloodCount = buildResult("blood-count", {
      hasMember: [
        { reference: `${RESOURCE_TYPE.QUESTIONNAIRE_RESPONSE}/hemoglobin` },
      ],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            result: [createReference(bloodCount), createReference(hemoglobin)],
          },
          [bloodCount, hemoglobin],
        ),
      ),
    ).toEqual([
      [0, "blood-count"],
      [1, "Test"],
      [0, "hemoglobin"],
    ]);
  });

  it("lists a test kept inside the report once, under a panel also kept there", () => {
    const sodium = buildResult("sodium");
    const metabolicPanel = buildResult("metabolic-panel", {
      hasMember: [containedReference(sodium)],
    });

    expect(
      listTestsByDepth(
        summarize({
          contained: [metabolicPanel, sodium],
          result: [
            containedReference(sodium),
            containedReference(metabolicPanel),
          ],
        }),
      ),
    ).toEqual([
      [0, "metabolic-panel"],
      [1, "sodium"],
    ]);
  });

  it("keeps a test the report lists on its own when its panel was entered in error", () => {
    const hemoglobin = buildResult("hemoglobin");
    const mistakenPanel = buildResult("blood-count", {
      status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
      hasMember: [createReference(hemoglobin)],
    });

    expect(
      listTestsByDepth(
        summarize(
          {
            result: [
              createReference(mistakenPanel),
              createReference(hemoglobin),
            ],
          },
          [mistakenPanel, hemoglobin],
        ),
      ),
    ).toEqual([[0, "hemoglobin"]]);
  });

  it("keeps a test the report lists on its own when the test it sits under in a panel was entered in error", () => {
    const hemoglobin = buildResult("hemoglobin");
    const mistakenSubpanel = buildResult("red-cell-indices", {
      status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
      hasMember: [createReference(hemoglobin)],
    });
    const panel = buildResult("blood-count", {
      hasMember: [createReference(mistakenSubpanel)],
    });

    expect(
      listTestsByDepth(
        summarize(
          { result: [createReference(panel), createReference(hemoglobin)] },
          [panel, mistakenSubpanel, hemoglobin],
        ),
      ),
    ).toEqual([
      [0, "blood-count"],
      [0, "hemoglobin"],
    ]);
  });

  it("keeps both results the report lists when each names the other as one of its tests", () => {
    const first = buildResult("first", {
      hasMember: [{ reference: `${RESOURCE_TYPE.OBSERVATION}/second` }],
    });
    const second = buildResult("second", {
      hasMember: [{ reference: `${RESOURCE_TYPE.OBSERVATION}/first` }],
    });

    expect(
      listTestsByDepth(
        summarize(
          { result: [createReference(first), createReference(second)] },
          [first, second],
        ),
      ),
    ).toEqual([
      [0, "first"],
      [1, "second"],
      [0, "second"],
      [1, "first"],
    ]);
  });

  it("lists a panel that holds itself only once", () => {
    const panel = buildResult("panel", {
      hasMember: [
        { reference: `${RESOURCE_TYPE.OBSERVATION}/panel` },
        { reference: `${RESOURCE_TYPE.OBSERVATION}/glucose` },
      ],
    });

    expect(
      listTestsByDepth(
        summarize({ result: [createReference(panel)] }, [
          panel,
          buildResult("glucose"),
        ]),
      ),
    ).toEqual([
      [0, "panel"],
      [1, "glucose"],
    ]);
  });

  it.each([
    [
      "a quantity with its unit",
      { valueQuantity: { value: 24, unit: "ng/mL" } },
      "24 ng/mL",
    ],
    [
      "a coded value",
      { valueCodeableConcept: { text: "Negative" } },
      "Negative",
    ],
    ["text", { valueString: "Clear, yellow" }, "Clear, yellow"],
    ["a whole number", { valueInteger: 0 }, "0"],
    ["yes", { valueBoolean: true }, "Yes"],
    ["no", { valueBoolean: false }, "No"],
    [
      "a ratio, such as a titer",
      { valueRatio: { numerator: { value: 1 }, denominator: { value: 64 } } },
      "1:64",
    ],
    [
      "a range",
      {
        valueRange: {
          low: { value: 2, unit: "mg/dL" },
          high: { value: 4, unit: "mg/dL" },
        },
      },
      "2 - 4 mg/dL",
    ],
    [
      "a period of calendar days, on the days written",
      { valuePeriod: { start: "2026-10-18", end: "2026-10-20" } },
      "October 18, 2026 - October 20, 2026",
    ],
    [
      "a period with only a start",
      { valuePeriod: { start: "2026-10-18" } },
      "From October 18, 2026",
    ],
    [
      "a period with only an end",
      { valuePeriod: { end: "2026-10-20" } },
      "Until October 20, 2026",
    ],
    ["a date", { valueDateTime: "2026-10-18" }, "October 18, 2026"],
    ["a time of day, as written", { valueTime: "07:30:00" }, "7:30 AM"],
    [
      "that a device recording is not shown",
      {
        valueSampledData: {
          origin: { value: 0, unit: "mV" },
          period: 10,
          dimensions: 1,
          data: "2 4 3",
        },
      },
      "Device recording, not shown here",
    ],
    [
      "why there is none",
      { dataAbsentReason: { coding: [{ display: "Not performed" }] } },
      "Not performed",
    ],
    ["that there is none", {}, "No value"],
    [
      "that there is none for a ratio with a note standing in for both numbers",
      {
        valueRatio: {
          extension: [
            {
              url: "http://example.org/titer-note",
              valueString: "Below detection",
            },
          ],
        },
      },
      "No value",
    ],
    [
      "that there is none for a ratio whose sides carry only a unit",
      {
        valueRatio: { numerator: { unit: "mg" }, denominator: { unit: "mL" } },
      },
      "No value",
    ],
    [
      "why there is none for a ratio with no number on either side",
      {
        valueRatio: {},
        dataAbsentReason: { coding: [{ display: "Not performed" }] },
      },
      "Not performed",
    ],
  ])("shows %s as the value", (_, overrides, value) => {
    showDatesInChicago();

    expect(summarizeOnlyResult(overrides).value).toBe(value);
  });

  it("lists each part of a multi-part result under it, a level deeper, with the part's own value, reference range and flag, after the result's own value", () => {
    showDatesInChicago();
    const bloodPressure = buildResult("blood-pressure", {
      component: [
        {
          code: { text: "Systolic" },
          valueQuantity: { value: 142, unit: "mmHg" },
          referenceRange: [{ high: { value: 120, unit: "mmHg" } }],
          interpretation: [{ coding: [OBSERVATION_INTERPRETATION.HIGH] }],
        },
        {
          code: { text: "Diastolic" },
          dataAbsentReason: { text: "Cuff slipped" },
        },
        { code: { text: "Readings taken" }, valueInteger: 3 },
        { code: { text: "Taken on" }, valueDateTime: "2026-10-18" },
      ],
    });
    const urineCulture = buildResult("urine-culture", {
      valueInteger: 7,
      component: [
        {
          code: { text: "Colony count" },
          valueQuantity: { value: 100000, unit: "CFU/mL" },
        },
      ],
    });

    const { results } = summarize(
      {
        result: [createReference(bloodPressure), createReference(urineCulture)],
      },
      [bloodPressure, urineCulture],
    );

    expect(
      results.map(({ depth, flag, referenceRanges, test, value }) => [
        depth,
        test,
        value,
        referenceRanges,
        flag,
      ]),
    ).toEqual([
      [0, "blood-pressure", "", [], ""],
      [1, "Systolic", "142 mmHg", ["<= 120 mmHg"], "High"],
      [1, "Diastolic", "Cuff slipped", [], ""],
      [1, "Readings taken", "3", [], ""],
      [1, "Taken on", "October 18, 2026", [], ""],
      [0, "urine-culture", "7", [], ""],
      [1, "Colony count", "100000 CFU/mL", [], ""],
    ]);
  });

  it("shows a result's status unless it is final", () => {
    expect(summarizeOnlyResult({}).status).toBe("");
    expect(
      [
        OBSERVATION_STATUS.PRELIMINARY,
        OBSERVATION_STATUS.CORRECTED,
        OBSERVATION_STATUS.CANCELLED,
      ].map((status) => summarizeOnlyResult({ status }).status),
    ).toEqual(["Preliminary", "Corrected", "Cancelled"]);
  });

  it.each([
    [
      "its text first",
      [{ text: "Under 200 mg/dL", high: { value: 200, unit: "mg/dL" } }],
      ["Under 200 mg/dL"],
    ],
    [
      "both ends",
      [
        {
          low: { value: 30, unit: "ng/mL" },
          high: { value: 100, unit: "ng/mL" },
        },
      ],
      ["30 - 100 ng/mL"],
    ],
    [
      "a lower end only",
      [{ low: { value: 12, unit: "ng/mL" } }],
      [">= 12 ng/mL"],
    ],
    ["an upper end only", [{ high: { value: 5.7, unit: "%" } }], ["<= 5.7%"]],
    [
      "each of several ranges",
      [{ text: "Women: 12 to 150 ng/mL" }, { text: "Men: 30 to 400 ng/mL" }],
      ["Women: 12 to 150 ng/mL", "Men: 30 to 400 ng/mL"],
    ],
    [
      "the kind of range, whom it applies to and at what age",
      [
        {
          low: { value: 13.5, unit: "g/dL" },
          high: { value: 17.5, unit: "g/dL" },
          type: { text: "Normal range" },
          appliesTo: [{ text: "Male" }],
          age: {
            low: { value: 18, unit: "years" },
            high: { value: 65, unit: "years" },
          },
        },
        {
          low: { value: 12, unit: "g/dL" },
          high: { value: 15.5, unit: "g/dL" },
          appliesTo: [{ coding: [{ display: "Female" }] }],
        },
      ],
      [
        "Normal range, Male, 18 - 65 years: 13.5 - 17.5 g/dL",
        "Female: 12 - 15.5 g/dL",
      ],
    ],
    ["nothing when a range has no ends and no text", [{}], []],
  ])("shows a reference range by %s", (_, referenceRange, referenceRanges) => {
    expect(summarizeOnlyResult({ referenceRange }).referenceRanges).toEqual(
      referenceRanges,
    );
  });

  it("names each flag the lab sent: its own name, else HL7's name for its code in either HL7 code system, else the code itself", () => {
    expect(
      summarizeOnlyResult({
        interpretation: [
          {
            coding: [
              {
                code: OBSERVATION_INTERPRETATION.LOW.code,
                display: OBSERVATION_INTERPRETATION.LOW.display,
              },
            ],
          },
          { text: "Critical" },
          {
            coding: [
              {
                system: CODE_SYSTEM.OBSERVATION_INTERPRETATION,
                code: OBSERVATION_INTERPRETATION.SIGNIFICANTLY_HIGH.code,
              },
            ],
          },
          {
            coding: [
              {
                system: CODE_SYSTEM.OBSERVATION_INTERPRETATION_VERSION_TWO,
                code: OBSERVATION_INTERPRETATION.REACTIVE.code,
              },
            ],
          },
          { coding: [{ code: OBSERVATION_INTERPRETATION.ABNORMAL.code }] },
          {},
        ],
      }).flag,
    ).toBe(
      [
        OBSERVATION_INTERPRETATION.LOW.display,
        "Critical",
        OBSERVATION_INTERPRETATION.SIGNIFICANTLY_HIGH.display,
        OBSERVATION_INTERPRETATION.REACTIVE.display,
        OBSERVATION_INTERPRETATION.ABNORMAL.code,
      ].join(", "),
    );
    expect(summarizeOnlyResult({}).flag).toBe("");
  });

  it("names the flags HL7 has since deprecated, and the one code of version 2 that version 3 lacks", () => {
    const codeIn = (system: string, code: string) => ({
      coding: [{ system, code }],
    });

    expect(
      summarizeOnlyResult({
        interpretation: [
          codeIn(
            CODE_SYSTEM.OBSERVATION_INTERPRETATION,
            OBSERVATION_INTERPRETATION.DEPRECATED_SIGNIFICANTLY_HIGH.code,
          ),
          codeIn(
            CODE_SYSTEM.OBSERVATION_INTERPRETATION_VERSION_TWO,
            OBSERVATION_INTERPRETATION.MODERATELY_SUSCEPTIBLE.code,
          ),
          codeIn(
            CODE_SYSTEM.OBSERVATION_INTERPRETATION_VERSION_TWO,
            OBSERVATION_INTERPRETATION.QUALITY_CONTROL_FAILURE.code,
          ),
          codeIn(
            CODE_SYSTEM.OBSERVATION_INTERPRETATION_VERSION_TWO,
            OBSERVATION_INTERPRETATION_VERSION_TWO.NO_RANGE_DEFINED.code,
          ),
        ],
      }).flag,
    ).toBe(
      [
        OBSERVATION_INTERPRETATION.DEPRECATED_SIGNIFICANTLY_HIGH.display,
        OBSERVATION_INTERPRETATION.MODERATELY_SUSCEPTIBLE.display,
        OBSERVATION_INTERPRETATION.QUALITY_CONTROL_FAILURE.display,
        OBSERVATION_INTERPRETATION_VERSION_TWO.NO_RANGE_DEFINED.display,
      ].join(", "),
    );
  });

  it("names a result by its first named coding", () => {
    expect(
      summarizeOnlyResult({
        code: {
          coding: [
            { code: "2345-7" },
            {
              code: "2345-7",
              display: "Glucose [Mass/volume] in Serum or Plasma",
            },
          ],
        },
      }).test,
    ).toBe("Glucose [Mass/volume] in Serum or Plasma");
    expect(
      summarizeOnlyResult({ code: { coding: [{ code: "2345-7" }] } }).test,
    ).toBe("Test");
  });
});

describe("where a report came from", () => {
  it("names its source, and words when its source last updated it and when the portal received it, in the patient's time zone", () => {
    showDatesInChicago();

    expect(
      summarize({
        issued: "2026-10-19T09:00:00-05:00",
        meta: { source: harborLaboratory.address, lastUpdated: RECEIVED_AT },
      }),
    ).toMatchObject({
      received: "October 28, 2026",
      source: harborLaboratory.name,
      sourceUpdated: "October 19, 2026",
    });
  });

  it("names no source and words neither date when the report gives none", () => {
    expect(summarize({})).toMatchObject({
      received: "",
      source: "",
      sourceUpdated: "",
    });
  });
});
