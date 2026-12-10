import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

interface FamilyMembersErrorProperties {
  onRetry: () => void;
}

const FamilyMembersError: FC<FamilyMembersErrorProperties> = ({ onRetry }) => (
  <Block role="alert" data-testid="family-members-error">
    <Banner
      kind={KIND.negative}
      action={{ label: "Try again", onClick: onRetry }}
      overrides={{
        Root: { props: { "aria-label": "Family members error" } },
      }}
    >
      Could not load the records this account can open.
    </Banner>
  </Block>
);

export default FamilyMembersError;
