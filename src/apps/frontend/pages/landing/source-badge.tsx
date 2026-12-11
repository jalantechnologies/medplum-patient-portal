import type { FC } from "react";

import { findShadeIndex } from "./source-shade";

export const SourceDot: FC<{ source: string }> = ({ source }) => (
  <i className="bdg-d" data-shade={findShadeIndex(source)} aria-hidden="true" />
);

const SourceBadge: FC<{ source: string }> = ({ source }) => (
  <span className="bdg">
    <SourceDot source={source} />
    {source}
  </span>
);

export default SourceBadge;
