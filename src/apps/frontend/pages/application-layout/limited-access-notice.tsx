import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

import useLimitedAccessNotice from "./limited-access-notice.hook";

const LimitedAccessNotice: FC = () => {
  const { hasFailed, isUnrecorded, notice } = useLimitedAccessNotice();

  if (!notice) {
    return null;
  }
  return (
    <Block marginBottom="scale600" data-testid="limited-access-notice">
      <Banner
        kind={
          hasFailed ? KIND.negative : isUnrecorded ? KIND.warning : KIND.info
        }
        overrides={{ Root: { props: { "aria-label": "Your access" } } }}
      >
        {notice}
      </Banner>
    </Block>
  );
};

export default LimitedAccessNotice;
