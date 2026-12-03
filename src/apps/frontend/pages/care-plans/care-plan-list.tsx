import { Accordion, Panel } from "baseui/accordion";
import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { Card } from "baseui/card";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import {
  HeadingSmall,
  ParagraphMedium,
  ParagraphSmall,
} from "baseui/typography";
import type { FC } from "react";

import {
  HealthRecordNoteParagraph,
  RecordDetail,
  RecordListTabContent,
} from "../../components";
import type { CarePlanSummary, RecordListTab } from "../../types";
import { joinDetails, omitRepeatedDetail } from "../../utilities";

interface CarePlanListProperties {
  onViewPlan: (identifier: string) => void;
  tab: RecordListTab<CarePlanSummary>;
}

interface CarePlanCardProperties {
  carePlan: CarePlanSummary;
  onViewPlan: (identifier: string) => void;
  testIdentifier: string;
}

interface CarePlanPartProperties {
  carePlan: CarePlanSummary;
  testIdentifier: string;
}

const PlanAndNextSteps: FC<CarePlanPartProperties> = ({
  carePlan: { description, hasLinkedSteps, nextSteps, notes },
  testIdentifier,
}) => (
  <Block data-testid={`${testIdentifier}-plan`}>
    {description ? (
      <ParagraphMedium
        marginTop="0"
        whiteSpace="pre-line"
        data-testid={`${testIdentifier}-description`}
      >
        {description}
      </ParagraphMedium>
    ) : null}
    {notes.map((note, index) => (
      <HealthRecordNoteParagraph key={index} note={note} />
    ))}
    {nextSteps.length > 0 ? (
      <Block as="ul" marginTop="0" paddingLeft="scale800">
        {nextSteps.map((nextStep, index) => (
          <ParagraphMedium key={index} as="li" margin="0">
            {nextStep}
          </ParagraphMedium>
        ))}
      </Block>
    ) : null}
    {description || notes.length > 0 || nextSteps.length > 0 ? null : (
      <ParagraphMedium margin="0" color="contentSecondary">
        {hasLinkedSteps
          ? "This plan has steps linked to other records, such as an appointment."
          : "The clinic recorded no plan or open next steps."}
      </ParagraphMedium>
    )}
  </Block>
);

const DatesAndSource: FC<CarePlanPartProperties> = ({
  carePlan: { period, received, recorded, source },
  testIdentifier,
}) => (
  <Block
    as="dl"
    display="grid"
    gridTemplateColumns="2fr 3fr"
    gridGap="scale300"
    margin="0"
    data-testid={`${testIdentifier}-dates`}
  >
    <RecordDetail label="Plan dates" value={period} />
    <RecordDetail label="Recorded" value={recorded} />
    <RecordDetail label="Source" value={source} />
    <RecordDetail label="Received" value={received} />
  </Block>
);

const CarePlanCardHeader: FC<CarePlanPartProperties> = ({
  carePlan,
  testIdentifier,
}) => {
  const byline = joinDetails(
    carePlan.source,
    omitRepeatedDetail(carePlan.author, carePlan.source),
  );

  return (
    <Block
      display="flex"
      flexWrap
      alignItems="flex-start"
      justifyContent="space-between"
      gridGap="scale300"
    >
      <Block display="grid" gridGap="scale300">
        <HeadingSmall
          as="h2"
          margin="0"
          data-testid={`${testIdentifier}-title`}
        >
          {carePlan.title}
        </HeadingSmall>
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
      <Tag
        closeable={false}
        kind={TAG_KIND.neutral}
        size={TAG_SIZE.small}
        overrides={{
          Root: { props: { "data-testid": `${testIdentifier}-status` } },
        }}
      >
        {carePlan.status}
      </Tag>
    </Block>
  );
};

const CarePlanParts: FC<CarePlanPartProperties> = ({
  carePlan,
  testIdentifier,
}) => (
  <Accordion>
    <Panel
      title="Plan and next steps"
      overrides={{
        Header: {
          props: { "data-testid": `${testIdentifier}-plan-toggle` },
        },
      }}
    >
      <PlanAndNextSteps carePlan={carePlan} testIdentifier={testIdentifier} />
    </Panel>
    <Panel
      title="Dates and source"
      overrides={{
        Header: {
          props: { "data-testid": `${testIdentifier}-dates-toggle` },
        },
      }}
    >
      <DatesAndSource carePlan={carePlan} testIdentifier={testIdentifier} />
    </Panel>
  </Accordion>
);

const CarePlanCard: FC<CarePlanCardProperties> = ({
  carePlan,
  onViewPlan,
  testIdentifier,
}) => (
  <Block as="li" display="block" data-testid={testIdentifier}>
    <Card>
      <CarePlanCardHeader carePlan={carePlan} testIdentifier={testIdentifier} />
      <Block marginTop="scale600">
        <CarePlanParts carePlan={carePlan} testIdentifier={testIdentifier} />
      </Block>
      <Block marginTop="scale600">
        <Button
          kind={BUTTON_KIND.tertiary}
          size={BUTTON_SIZE.compact}
          aria-label={`View record: ${carePlan.title}`}
          onClick={() => onViewPlan(carePlan.identifier)}
          data-testid={`${testIdentifier}-view`}
        >
          View record
        </Button>
      </Block>
    </Card>
  </Block>
);

const CarePlanList: FC<CarePlanListProperties> = ({ onViewPlan, tab }) => (
  <RecordListTabContent tab={tab}>
    {(carePlans) => (
      <Block
        as="ul"
        display="grid"
        gridGap="scale600"
        margin="0"
        padding="0"
        data-testid={`${tab.key}-list`}
      >
        {carePlans.map((carePlan) => (
          <CarePlanCard
            key={carePlan.identifier}
            carePlan={carePlan}
            onViewPlan={onViewPlan}
            testIdentifier={`${tab.key}-record`}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default CarePlanList;
