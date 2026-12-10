import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { FactValue, RouterLink } from "../../components";
import { useRecordAddress } from "../../hooks";
import type { Fact, Nullable } from "../../types";

interface OverviewLink {
  label: string;
  path: string;
}

interface OverviewFactProperties extends Fact {
  label: string;
  link?: Nullable<OverviewLink>;
  testIdentifier: string;
}

const OverviewFact: FC<OverviewFactProperties> = ({
  hasFailed,
  isLoading,
  label,
  link,
  testIdentifier,
  value,
}) => {
  const { entryState } = useRecordAddress();
  return (
    <Block display="grid" gridGap="scale300" alignContent="start">
      <ParagraphSmall as="dt" margin="0" color="contentSecondary">
        {label}
      </ParagraphSmall>
      <FactValue
        as="dd"
        hasFailed={hasFailed}
        isLoading={isLoading}
        testIdentifier={testIdentifier}
      >
        <HeadingSmall as="div" margin="0">
          {value}
        </HeadingSmall>
        {link ? (
          <Block marginTop="scale100">
            <Button
              href={link.path}
              kind={KIND.tertiary}
              size={SIZE.compact}
              aria-label={link.label}
              overrides={{
                BaseButton: { props: { $as: RouterLink, state: entryState } },
              }}
              data-testid={`${testIdentifier}-link`}
            >
              View
            </Button>
          </Block>
        ) : null}
      </FactValue>
    </Block>
  );
};

export default OverviewFact;
