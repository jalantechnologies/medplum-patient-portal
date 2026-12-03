import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import constant from "../../constants";
import { ALL_HEALTH_RECORDS_TAB } from "../../constants/routes";

interface UnreadKindsNoticeProperties {
  titles: string[];
}

const kindTitleList = new Intl.ListFormat(constant.LOCALE);

const UnreadKindsNotice: FC<UnreadKindsNoticeProperties> = ({ titles }) => (
  <Block
    role="status"
    data-testid={`${ALL_HEALTH_RECORDS_TAB.key}-unread-status`}
  >
    {titles.length > 0 ? (
      <ParagraphSmall
        marginTop="0"
        color="contentSecondary"
        data-testid={`${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`}
      >
        Could not load {kindTitleList.format(titles)}.
      </ParagraphSmall>
    ) : null}
  </Block>
);

export default UnreadKindsNotice;
