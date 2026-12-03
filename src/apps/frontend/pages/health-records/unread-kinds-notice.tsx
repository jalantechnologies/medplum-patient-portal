import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import constant from "../../constants";

interface UnreadKindsNoticeProperties {
  titles: string[];
}

const kindTitleList = new Intl.ListFormat(constant.LOCALE, {
  type: "conjunction",
});

const UnreadKindsNotice: FC<UnreadKindsNoticeProperties> = ({ titles }) => (
  <Block role="status" data-testid="all-records-unread-status">
    {titles.length > 0 ? (
      <ParagraphSmall
        marginTop="0"
        color="contentSecondary"
        data-testid="all-records-partly-unavailable"
      >
        Could not load {kindTitleList.format(titles)}.
      </ParagraphSmall>
    ) : null}
  </Block>
);

export default UnreadKindsNotice;
