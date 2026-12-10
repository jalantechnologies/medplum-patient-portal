import { ParagraphSmall } from "baseui/typography";
import type { FC, PropsWithChildren } from "react";

interface CardDetailProperties {
  testIdentifier: string;
}

const CardDetail: FC<PropsWithChildren<CardDetailProperties>> = ({
  children,
  testIdentifier,
}) => (
  <ParagraphSmall
    marginTop="scale100"
    marginBottom="0"
    color="contentSecondary"
    data-testid={testIdentifier}
  >
    {children}
  </ParagraphSmall>
);

export default CardDetail;
