import { Block } from "baseui/block";
import { HeadingSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordDetail } from "../../components";
import { useRecordDetailColumns, useRecordOwner } from "../../hooks";
import OtherNames from "./other-names";

const AboutYou: FC = () => {
  const { aboutHeading, fullName, recordAccess } = useRecordOwner();
  const recordDetailColumns = useRecordDetailColumns();

  return (
    <Block as="section">
      <HeadingSmall as="h2" margin="0" data-testid="about-you-heading">
        {aboutHeading}
      </HeadingSmall>
      <Block
        as="dl"
        display="grid"
        gridTemplateColumns={recordDetailColumns}
        gridGap="scale600"
        marginTop="scale800"
        marginBottom="0"
        data-testid="about-you"
      >
        <RecordDetail label="Patient" value={fullName} />
        <RecordDetail label="Record access" value={recordAccess} />
      </Block>
      <OtherNames />
    </Block>
  );
};

export default AboutYou;
