import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import type { FC } from "react";

import useLimitedAccessNotice from "./limited-access-notice.hook";

interface NoticeErrorProperties {
  isRetrying: boolean;
  notice: string;
  onRetry: () => void;
}

const NoticeError: FC<NoticeErrorProperties> = ({
  isRetrying,
  notice,
  onRetry,
}) => (
  <Block
    role="alert"
    marginBottom="scale600"
    data-testid="limited-access-notice"
  >
    <Banner
      kind={BANNER_KIND.negative}
      overrides={{ Root: { props: { "aria-label": "Your access" } } }}
    >
      <Block
        display="flex"
        flexWrap
        alignItems="center"
        gridColumnGap="scale300"
      >
        {notice}
        <Button
          kind={BUTTON_KIND.tertiary}
          size={SIZE.compact}
          isLoading={isRetrying}
          onClick={onRetry}
          data-testid="limited-access-notice-retry"
        >
          Try again
        </Button>
      </Block>
    </Banner>
  </Block>
);

const LimitedAccessNotice: FC = () => {
  const {
    hasFailed,
    isRetrying,
    isUnrecorded,
    loadedStatus,
    notice,
    noticeReference,
    retryConsentList,
  } = useLimitedAccessNotice();

  return (
    <Block
      ref={noticeReference}
      tabIndex={-1}
      data-testid="limited-access-notice-region"
    >
      {hasFailed ? (
        <NoticeError
          isRetrying={isRetrying}
          notice={notice}
          onRetry={() => void retryConsentList()}
        />
      ) : notice ? (
        <Block marginBottom="scale600" data-testid="limited-access-notice">
          <Banner
            kind={isUnrecorded ? BANNER_KIND.warning : BANNER_KIND.info}
            overrides={{ Root: { props: { "aria-label": "Your access" } } }}
          >
            {notice}
          </Banner>
        </Block>
      ) : null}
      <span
        role="status"
        className="visually-hidden"
        data-testid="limited-access-notice-status"
      >
        {loadedStatus}
      </span>
    </Block>
  );
};

export default LimitedAccessNotice;
