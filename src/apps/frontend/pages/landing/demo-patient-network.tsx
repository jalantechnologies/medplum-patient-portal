import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { readInitials } from "./landing-content";
import findShadeIndex from "./source-shade";

const placeSource = (index: number, sourceCount: number) => {
  if (sourceCount === 1) {
    return { x: 100, y: 26 };
  }
  const angle = (-90 + (360 / sourceCount) * index) * (Math.PI / 180);
  return { x: 100 + Math.cos(angle) * 74, y: 70 + Math.sin(angle) * 50 };
};

const DemoPatientNetwork: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const places = patient.sources.map((_, index) =>
    placeSource(index, patient.sources.length),
  );
  return (
    <svg viewBox="0 -12 200 172" className="net" aria-hidden="true">
      {places.map((place, index) => (
        <line
          key={patient.sources[index]}
          x1="100"
          y1="70"
          x2={place.x}
          y2={place.y}
          className="net-l"
          data-shade={findShadeIndex(patient.sources[index])}
          style={{ animationDelay: `${index * 0.12}s` }}
        />
      ))}
      {places.map((place, index) => (
        <g
          key={`node-${patient.sources[index]}`}
          className="net-n"
          style={{
            animationDelay: `${0.2 + index * 0.12}s`,
            transformOrigin: `${place.x}px ${place.y}px`,
          }}
        >
          <circle
            cx={place.x}
            cy={place.y}
            r="9"
            data-shade={findShadeIndex(patient.sources[index])}
            stroke="#000"
            strokeWidth="1.5"
          />
          <text
            x={place.x}
            y={place.y < 60 ? place.y - 15 : place.y + 23}
            textAnchor="middle"
            className="t-net"
          >
            {patient.sources[index]}
          </text>
        </g>
      ))}
      <circle
        cx="100"
        cy="70"
        r="22"
        fill="#fff"
        stroke="#000"
        strokeWidth="2"
      />
      <text
        x="100"
        y="75"
        textAnchor="middle"
        className="t-init"
        data-testid="demo-patient-initials"
      >
        {readInitials(patient.name)}
      </text>
    </svg>
  );
};

export default DemoPatientNetwork;
