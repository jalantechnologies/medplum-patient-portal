import { Block } from "baseui/block";
import { Card } from "baseui/card";
import type { FC } from "react";

import {
  HealthRecordNoteParagraph,
  RecordDetail,
  RecordListTabContent,
} from "../../components";
import type { RecordListTab } from "../../types";
import { joinDetails, omitRepeatedDetail } from "../../utilities";
import type { GoalSummary } from "./goal-summary";
import RecordCardHeader from "./record-card-header";

interface GoalListProperties {
  tab: RecordListTab<GoalSummary>;
}

interface GoalCardProperties {
  goal: GoalSummary;
  testIdentifier: string;
}

const GoalDetails: FC<GoalCardProperties> = ({ goal, testIdentifier }) => (
  <Block
    as="dl"
    display="grid"
    gridTemplateColumns="2fr 3fr"
    gridGap="scale300"
    margin="0"
    data-testid={`${testIdentifier}-dates`}
  >
    <RecordDetail label="Started" value={goal.started} />
    {goal.targets.map((target, index) => (
      <RecordDetail key={index} label="Target" value={target} />
    ))}
    <RecordDetail label="For" value={goal.addresses} />
    <RecordDetail label="Status changed" value={goal.statusChanged} />
    <RecordDetail label="Source" value={goal.source} />
    <RecordDetail label="Received" value={goal.received} />
  </Block>
);

const GoalCard: FC<GoalCardProperties> = ({ goal, testIdentifier }) => (
  <Block as="li" display="block" data-testid={testIdentifier}>
    <Card>
      <RecordCardHeader
        byline={joinDetails(
          goal.source,
          omitRepeatedDetail(goal.expressedBy, goal.source),
        )}
        isCompact
        tags={[
          { label: goal.status, testIdentifier: `${testIdentifier}-status` },
          {
            label: goal.achievementStatus,
            testIdentifier: `${testIdentifier}-achievement`,
          },
        ]}
        testIdentifier={testIdentifier}
        title={goal.title}
      />
      <Block marginTop="scale600">
        <GoalDetails goal={goal} testIdentifier={testIdentifier} />
      </Block>
      {goal.notes.map((note, index) => (
        <HealthRecordNoteParagraph key={index} note={note} />
      ))}
    </Card>
  </Block>
);

const GoalList: FC<GoalListProperties> = ({ tab }) => (
  <RecordListTabContent tab={tab}>
    {(goals) => (
      <Block
        as="ul"
        display="grid"
        gridGap="scale600"
        margin="0"
        padding="0"
        data-testid={`${tab.key}-list`}
      >
        {goals.map((goal) => (
          <GoalCard
            key={goal.identifier}
            goal={goal}
            testIdentifier={`${tab.key}-record`}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default GoalList;
