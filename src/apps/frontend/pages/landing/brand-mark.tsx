import type { FC } from "react";

const BrandMark: FC = () => (
  <svg
    className="mark"
    width="28"
    height="28"
    viewBox="0 0 28 28"
    aria-hidden="true"
  >
    <rect width="28" height="28" rx="6" fill="#000" />
    <path
      d="M14 7v14M7 14h14"
      stroke="#fff"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export default BrandMark;
