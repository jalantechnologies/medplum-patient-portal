import type { FC } from "react";

import HeroRecordCard from "./hero-record-card";
import LandingIcon from "./landing-icon";
import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";
import useMotionAllowed from "./motion-allowed.hook";
import SourceBadge, { SourceDot } from "./source-badge";
import findShadeIndex from "./source-shade";

const SOURCE_TOPS = [36, 140, 244, 348];

const WIRES = SOURCE_TOPS.map(
  (top, index) =>
    `M196 ${top + 28} C 262 ${top + 28}, 268 ${126 + index * 76}, 334 ${126 + index * 76}`,
);

const HeroWires: FC = () => {
  const isMotionAllowed = useMotionAllowed();
  return (
    <>
      {WIRES.map((wire, index) => (
        <path
          key={wire}
          d={wire}
          className="wire"
          data-shade={findShadeIndex(EXAMPLE_SOURCES[index])}
          style={{ animationDelay: `${index * 0.15}s` }}
        />
      ))}
      {isMotionAllowed &&
        WIRES.map((wire, index) => (
          <circle
            key={`pulse-${wire}`}
            r="5"
            data-shade={findShadeIndex(EXAMPLE_SOURCES[index])}
          >
            <animateMotion
              dur="2.6s"
              repeatCount="indefinite"
              begin={`${index * 0.55}s`}
              path={wire}
            />
          </circle>
        ))}
    </>
  );
};

const HeroFlow: FC = () => (
  <svg viewBox="0 0 600 420" className="flow" aria-hidden="true">
    <HeroWires />
    {EXAMPLE_SOURCES.map((source, index) => (
      <g
        key={source}
        className="node"
        transform={`translate(0 ${SOURCE_TOPS[index]})`}
      >
        <rect width="196" height="56" rx="10" fill="#fff" stroke="#E2E2E2" />
        <circle
          cx="28"
          cy="28"
          r="9"
          data-shade={findShadeIndex(source)}
          stroke="#000"
          strokeWidth="1.5"
        />
        <text x="48" y="33" className="t-src">
          {source}
        </text>
      </g>
    ))}
    <HeroRecordCard />
  </svg>
);

const HeroFlowForSmallScreens: FC = () => (
  <div className="flow-m" aria-hidden="true">
    <ul className="fm-src">
      {EXAMPLE_SOURCES.map((source) => (
        <li key={source}>
          <SourceDot source={source} /> {source}
        </li>
      ))}
    </ul>
    <span className="fm-arrow">
      <LandingIcon name="arrow" size={22} />
    </span>
    <div className="fm-card">
      <b>Your record</b>
      {EXAMPLE_RECORDS.map((record) => (
        <span key={record.kind} className="fm-row">
          <i />
          <SourceBadge source={record.source} />
        </span>
      ))}
    </div>
  </div>
);

const HeroDiagram: FC = () => (
  <figure className="hero-fig" aria-labelledby="hero-fig-cap">
    <HeroFlow />
    <HeroFlowForSmallScreens />
    <figcaption id="hero-fig-cap" className="fig-cap">
      <span className="dotkey" /> Four example sources, one record. Each record
      keeps the badge of the clinic or lab it came from.
    </figcaption>
  </figure>
);

export default HeroDiagram;
