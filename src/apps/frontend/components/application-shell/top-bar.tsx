import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC, ReactNode } from "react";

interface TopBarProperties {
  brand: string;
  isNavigationOpen: boolean;
  onOpenNavigation: () => void;
  patientSwitcher: ReactNode;
}

const TopBar: FC<TopBarProperties> = ({
  brand,
  isNavigationOpen,
  onOpenNavigation,
  patientSwitcher,
}) => (
  <Block
    as="header"
    display="flex"
    flexWrap
    alignItems="center"
    justifyContent="space-between"
    gridGap="scale500"
    minHeight="scale1200"
    paddingTop="scale600"
    paddingBottom="scale600"
    paddingLeft="scale800"
    paddingRight="scale800"
  >
    <Block
      display="grid"
      gridAutoFlow="column"
      justifyContent="start"
      alignItems="center"
      gridColumnGap="scale500"
    >
      <Block display={["block", "block", "block", "none"]}>
        <Button
          kind={KIND.tertiary}
          size={SIZE.compact}
          aria-label="Open navigation"
          aria-expanded={isNavigationOpen}
          onClick={onOpenNavigation}
          data-testid="open-navigation"
        >
          ☰
        </Button>
      </Block>
      <ParagraphSmall margin="0" color="contentSecondary">
        {brand}
      </ParagraphSmall>
    </Block>
    {patientSwitcher}
  </Block>
);

export default TopBar;
