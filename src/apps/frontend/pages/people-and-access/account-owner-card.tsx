import { Block } from "baseui/block";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import { LabelLarge, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

interface AccountOwnerCardProperties {
  fullName: string;
}

const AccountOwnerCard: FC<AccountOwnerCardProperties> = ({ fullName }) => (
  <Block
    display="flex"
    flexWrap
    alignItems="center"
    justifyContent="space-between"
    paddingTop="scale600"
    paddingBottom="scale600"
    data-testid="account-owner"
  >
    <Block>
      <LabelLarge as="h2" margin="0" data-testid="account-owner-name">
        {fullName}
      </LabelLarge>
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid="account-owner-access"
      >
        Account owner · Access to your own record
      </ParagraphSmall>
    </Block>
    <Tag
      closeable={false}
      kind={TAG_KIND.neutral}
      size={TAG_SIZE.small}
      overrides={{
        Root: { props: { "data-testid": "account-owner-access-level" } },
      }}
    >
      Full access
    </Tag>
  </Block>
);

export default AccountOwnerCard;
