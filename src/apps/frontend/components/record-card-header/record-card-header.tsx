import { Block } from "baseui/block";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { HeadingSmall, LabelMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

interface RecordCardTag {
  kind?: (typeof TAG_KIND)[keyof typeof TAG_KIND];
  label: string;
  testIdentifier: string;
}

interface RecordCardHeaderProperties {
  byline: string;
  headingLevel?: "h2" | "h3";
  isCompact?: boolean;
  tags: RecordCardTag[];
  testIdentifier: string;
  title: string;
}

const RecordCardHeader: FC<RecordCardHeaderProperties> = ({
  byline,
  headingLevel = "h2",
  isCompact = false,
  tags,
  testIdentifier,
  title,
}) => (
  <Block
    display="flex"
    flexWrap
    alignItems="flex-start"
    justifyContent="space-between"
    gridGap="scale300"
  >
    <Block display="grid" gridGap={isCompact ? "scale100" : "scale300"}>
      {isCompact ? (
        <LabelMedium
          as={headingLevel}
          margin="0"
          data-testid={`${testIdentifier}-title`}
        >
          {title}
        </LabelMedium>
      ) : (
        <HeadingSmall
          as={headingLevel}
          margin="0"
          data-testid={`${testIdentifier}-title`}
        >
          {title}
        </HeadingSmall>
      )}
      {byline ? (
        <ParagraphSmall
          margin="0"
          color="contentSecondary"
          data-testid={`${testIdentifier}-byline`}
        >
          {byline}
        </ParagraphSmall>
      ) : null}
    </Block>
    {tags.some(({ label }) => label) ? (
      <Block display="flex" flexWrap gridGap="scale100">
        {tags.map(({ kind, label, testIdentifier: tagTestIdentifier }) =>
          label ? (
            <Tag
              key={tagTestIdentifier}
              closeable={false}
              kind={kind ?? TAG_KIND.neutral}
              overrides={{
                Root: { props: { "data-testid": tagTestIdentifier } },
              }}
            >
              {label}
            </Tag>
          ) : null,
        )}
      </Block>
    ) : null}
  </Block>
);

export default RecordCardHeader;
