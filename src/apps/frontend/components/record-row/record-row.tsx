import { Block } from "baseui/block";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import { ParagraphSmall, ParagraphXSmall } from "baseui/typography";
import type { FC, PropsWithChildren } from "react";

import { joinDetails, omitRepeatedDetail } from "../../utilities";
import DetailRow from "../detail-row/detail-row";

interface RecordRowProperties extends PropsWithChildren {
  author: string;
  date: string;
  source: string;
  status: string;
  testIdentifier: string;
  title: string;
}

const RecordRow: FC<RecordRowProperties> = ({
  author,
  children,
  date,
  source,
  status,
  testIdentifier,
  title,
}) => {
  const sourceAndDate = joinDetails(source, date);
  const authorNotSource = omitRepeatedDetail(author, source);

  return (
    <Block as="li" display="block" data-testid={testIdentifier}>
      <DetailRow
        title={title}
        details={
          <>
            {sourceAndDate ? (
              <ParagraphSmall margin="0" color="contentSecondary">
                {sourceAndDate}
              </ParagraphSmall>
            ) : null}
            {authorNotSource ? (
              <ParagraphXSmall margin="0" color="contentTertiary">
                {authorNotSource}
              </ParagraphXSmall>
            ) : null}
          </>
        }
      >
        {status ? (
          <Tag
            closeable={false}
            kind={TAG_KIND.neutral}
            size={TAG_SIZE.small}
            overrides={{
              Root: { props: { "data-testid": `${testIdentifier}-status` } },
            }}
          >
            {status}
          </Tag>
        ) : null}
        {children}
      </DetailRow>
    </Block>
  );
};

export default RecordRow;
