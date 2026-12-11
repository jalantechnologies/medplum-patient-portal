import type { FC } from "react";

interface StatusTagProperties {
  text: string;
  isHighlighted?: boolean;
}

export const StatusTag: FC<StatusTagProperties> = ({
  isHighlighted = false,
  text,
}) => <span className={`st ${isHighlighted ? "st-on" : ""}`}>{text}</span>;

interface ReferenceRangeProperties {
  low: number;
  high: number;
  value: number;
}

export const ReferenceRange: FC<ReferenceRangeProperties> = ({
  high,
  low,
  value,
}) => (
  <span className="rng" aria-hidden="true">
    <span
      className="rng-z"
      style={{ left: `${low}%`, width: `${high - low}%` }}
    />
    <span className="rng-m" style={{ left: `${value}%` }} />
  </span>
);
