import type { FC } from "react";

import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";

const HeroRecordCard: FC = () => (
  <g transform="translate(334 20)">
    <rect width="266" height="384" rx="16" fill="#000" />
    <text x="22" y="42" className="t-card-h">
      Your record
    </text>
    <rect x="176" y="24" width="70" height="26" rx="13" fill="#333" />
    <text x="211" y="41.5" textAnchor="middle" className="t-chip">
      {`${EXAMPLE_SOURCES.length} sources`}
    </text>
    {EXAMPLE_RECORDS.map((record, index) => (
      <g key={record.kind} transform={`translate(16 ${78 + index * 76})`}>
        <g className="rec" style={{ animationDelay: `${0.5 + index * 0.18}s` }}>
          <rect width="234" height="60" rx="10" fill="#1F1F1F" />
          <text x="12" y="26" className="t-kind">
            {record.kind}
          </text>
          <rect
            x="12"
            y="36"
            width="54"
            height="7"
            rx="3.5"
            fill="#fff"
            opacity=".35"
          />
          <rect x="106" y="17" width="118" height="26" rx="13" fill="#fff" />
          <text x="165" y="34" textAnchor="middle" className="t-src-s">
            {record.source}
          </text>
        </g>
      </g>
    ))}
  </g>
);

export default HeroRecordCard;
