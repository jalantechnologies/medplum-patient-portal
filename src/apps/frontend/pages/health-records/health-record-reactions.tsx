import { Block } from "baseui/block";
import {
  HeadingXSmall,
  ParagraphMedium,
  ParagraphSmall,
} from "baseui/typography";
import { useId, type FC } from "react";

import { HealthRecordNoteParagraph } from "../../components";
import type { HealthRecordReaction } from "./health-record-summary";

interface HealthRecordReactionsProperties {
  reactions: HealthRecordReaction[];
}

interface HealthRecordReactionItemProperties {
  reaction: HealthRecordReaction;
}

const HealthRecordReactionItem: FC<HealthRecordReactionItemProperties> = ({
  reaction: { description, details, manifestation, notes },
}) => (
  <Block as="li" marginTop="scale300" data-testid="health-record-reaction">
    <ParagraphMedium
      margin="0"
      data-testid="health-record-reaction-manifestation"
    >
      {manifestation}
    </ParagraphMedium>
    {details ? (
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid="health-record-reaction-details"
      >
        {details}
      </ParagraphSmall>
    ) : null}
    {description ? (
      <ParagraphSmall
        marginTop="scale100"
        marginBottom="0"
        whiteSpace="pre-line"
        data-testid="health-record-reaction-description"
      >
        {description}
      </ParagraphSmall>
    ) : null}
    {notes.map((note, index) => (
      <HealthRecordNoteParagraph key={index} note={note} />
    ))}
  </Block>
);

const HealthRecordReactions: FC<HealthRecordReactionsProperties> = ({
  reactions,
}) => {
  const headingIdentifier = useId();

  return reactions.length > 0 ? (
    <Block
      as="section"
      marginTop="scale600"
      aria-labelledby={headingIdentifier}
      data-testid="health-record-reactions"
    >
      <HeadingXSmall as="h2" margin="0" id={headingIdentifier}>
        Reactions
      </HeadingXSmall>
      <Block as="ul" marginTop="0" marginBottom="0">
        {reactions.map((reaction, index) => (
          <HealthRecordReactionItem key={index} reaction={reaction} />
        ))}
      </Block>
    </Block>
  ) : null;
};

export default HealthRecordReactions;
