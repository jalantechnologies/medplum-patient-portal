import LandingIcon from "./landing-icon";
import SourceBadge from "./source-badge";
import { ReferenceRange, StatusTag } from "./tour-marks";

const PRESCRIPTIONS = [
  {
    name: "Triamcinolone 0.1% cream",
    instruction:
      "Apply a thin layer to affected skin twice daily for up to 14 days, as prescribed.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    date: "Oct 20, 2026",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction:
      "Take one tablet by mouth once daily when allergy symptoms occur.",
    prescriber: "Dr. Ruth Alvarez",
    source: "Pine Family Clinic",
    date: "Sep 14, 2026",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction: "Take one tablet by mouth once daily for 14 days.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    date: "Jun 3, 2025",
    status: "Completed",
  },
];

const HEALTH_RECORDS = [
  {
    name: "Eczema",
    kind: "Condition",
    date: "Oct 20, 2026",
    source: "Oak Dermatology",
  },
  {
    name: "Blood pressure 118/76 mmHg",
    kind: "Measurement",
    date: "Oct 20, 2026",
    source: "Oak Dermatology",
  },
  {
    name: "Seasonal allergic rhinitis",
    kind: "Condition",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Grass pollen",
    kind: "Allergy",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Body weight 68 kg",
    kind: "Measurement",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Influenza vaccine",
    kind: "Immunization",
    date: "Oct 6, 2025",
    source: "Pine Family Clinic",
  },
  {
    name: "Skin biopsy",
    kind: "Procedure",
    date: "Mar 12, 2024",
    source: "Oak Dermatology",
  },
  {
    name: "Penicillin · unconfirmed",
    kind: "Allergy",
    date: "Mar 12, 2024",
    source: "Oak Dermatology",
  },
];

export const MEDICATIONS_DRAWING = (
  <div className="art art-md">
    {PRESCRIPTIONS.map((prescription) => (
      <div
        key={`${prescription.name}-${prescription.date}`}
        className={`ec md-r ${prescription.status === "Completed" ? "md-past" : ""}`}
      >
        <span className="pill-i">
          <LandingIcon name="pill" size={18} />
        </span>
        <div className="md-t">
          <div className="ec-h">
            <b>{prescription.name}</b>
            <StatusTag
              text={prescription.status}
              isHighlighted={prescription.status === "Active"}
            />
          </div>
          <span className="md-how">{prescription.instruction}</span>
          <span className="md-by">
            {prescription.prescriber} · prescribed {prescription.date}
          </span>
        </div>
        <SourceBadge source={prescription.source} />
      </div>
    ))}
  </div>
);

export const TEST_RESULTS_DRAWING = (
  <div className="art art-tr">
    <div className="ec tr-r">
      <div className="ec-h">
        <b>Vitamin D</b>
        <span className="flag">Low</span>
      </div>
      <p className="tr-v">
        24 <small>ng/mL</small>
      </p>
      <ReferenceRange low={25} high={83.3} value={20} />
      <div className="tr-k">
        <span>Reference range 30–100 ng/mL</span>
        <span>Oct 18, 2026</span>
      </div>
      <SourceBadge source="Harbor Laboratory" />
    </div>
    <div className="ec tr-r">
      <div className="ec-h">
        <b>Hemoglobin A1c</b>
        <StatusTag text="Normal" />
      </div>
      <p className="tr-v">
        5.4 <small>%</small>
      </p>
      <ReferenceRange low={25} high={65} value={60} />
      <div className="tr-k">
        <span>Reference range 4–5.6 %</span>
        <span>Sep 14, 2026</span>
      </div>
      <SourceBadge source="Pine Family Clinic" />
    </div>
  </div>
);

export const HEALTH_RECORDS_DRAWING = (
  <div className="art art-hr">
    <div className="seg" aria-hidden="true">
      <span className="on">Newest first</span>
      <span>By kind</span>
    </div>
    <div className="ec hr-list">
      {HEALTH_RECORDS.map((record) => (
        <p key={record.name}>
          <span className="hr-n">
            {record.name}
            <small>
              {record.kind} · {record.date}
            </small>
          </span>
          <SourceBadge source={record.source} />
        </p>
      ))}
    </div>
  </div>
);
