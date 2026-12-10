import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

import useLimitedAccessNotice from "./limited-access-notice.hook";

const LimitedAccessNotice: FC = () => {
  const { hasFailed, isUnrecorded, notice, noticeReference, retryConsentList } =
    useLimitedAccessNotice();

  return (
    <Block
      ref={noticeReference}
      tabIndex={-1}
      data-testid="limited-access-notice-region"
    >
      {notice ? (
        <Block marginBottom="scale600" data-testid="limited-access-notice">
          <Banner
            kind={
              hasFailed
                ? KIND.negative
                : isUnrecorded
                  ? KIND.warning
                  : KIND.info
            }
            action={
              hasFailed
                ? { label: "Try again", onClick: () => void retryConsentList() }
                : undefined
            }
            overrides={{ Root: { props: { "aria-label": "Your access" } } }}
          >
            {notice}
          </Banner>
        </Block>
      ) : null}
    </Block>
  );
};

export default LimitedAccessNotice;
