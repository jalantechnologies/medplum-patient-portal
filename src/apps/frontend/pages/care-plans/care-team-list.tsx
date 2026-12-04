import { Block } from "baseui/block";
import { Card } from "baseui/card";
import { ParagraphXSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordListTabContent } from "../../components";
import type { RecordListTab } from "../../types";
import { joinDetails } from "../../utilities";
import type { CareTeamMemberSummary } from "./care-team-member";
import RecordCardHeader from "./record-card-header";

interface CareTeamListProperties {
  tab: RecordListTab<CareTeamMemberSummary>;
}

interface CareTeamMemberCardProperties {
  member: CareTeamMemberSummary;
  testIdentifier: string;
}

const ROLE_SEPARATOR = ", ";

const CareTeamMemberCard: FC<CareTeamMemberCardProperties> = ({
  member,
  testIdentifier,
}) => (
  <Block as="li" display="block" data-testid={testIdentifier}>
    <Card>
      <RecordCardHeader
        byline={joinDetails(member.clinic, member.roles.join(ROLE_SEPARATOR))}
        isCompact
        tags={[]}
        testIdentifier={testIdentifier}
        title={member.name}
      />
      <ParagraphXSmall
        marginTop="scale100"
        marginBottom="0"
        color="contentTertiary"
      >
        Based on your available clinical records
      </ParagraphXSmall>
    </Card>
  </Block>
);

const CareTeamList: FC<CareTeamListProperties> = ({ tab }) => (
  <RecordListTabContent tab={tab}>
    {(members) => (
      <Block
        as="ul"
        display="grid"
        gridGap="scale600"
        margin="0"
        padding="0"
        data-testid={`${tab.key}-list`}
      >
        {members.map((member) => (
          <CareTeamMemberCard
            key={member.identifier}
            member={member}
            testIdentifier={`${tab.key}-record`}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default CareTeamList;
