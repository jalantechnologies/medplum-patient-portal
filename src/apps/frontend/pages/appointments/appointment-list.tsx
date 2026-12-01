import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { Card } from "baseui/card";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import {
  LabelMedium,
  ParagraphSmall,
  ParagraphXSmall,
} from "baseui/typography";
import type { FC } from "react";

import { RecordListTabContent } from "../../components";
import type { RecordListTab } from "../../types";
import { joinDetails, omitRepeatedDetail } from "../../utilities";
import type { AppointmentSummary } from "./appointment-summary";

interface AppointmentListProperties {
  onViewVisit: (identifier: string) => void;
  tab: RecordListTab<AppointmentSummary>;
}

interface AppointmentCardProperties {
  appointment: AppointmentSummary;
  onViewVisit: (identifier: string) => void;
  testIdentifier: string;
}

const AppointmentCard: FC<AppointmentCardProperties> = ({
  appointment,
  onViewVisit,
  testIdentifier,
}) => {
  const place = joinDetails(
    appointment.clinician,
    appointment.clinic,
    omitRepeatedDetail(appointment.address, appointment.clinic),
  );

  return (
    <Block as="li" display="block" data-testid={testIdentifier}>
      <Card>
        <Block
          display="flex"
          flexWrap
          alignItems="flex-start"
          justifyContent="space-between"
          gridGap="scale300"
        >
          <LabelMedium
            as="h2"
            margin="0"
            data-testid={`${testIdentifier}-title`}
          >
            {appointment.title}
          </LabelMedium>
          <Tag
            closeable={false}
            kind={TAG_KIND.neutral}
            size={TAG_SIZE.small}
            overrides={{
              Root: { props: { "data-testid": `${testIdentifier}-status` } },
            }}
          >
            {appointment.status}
          </Tag>
        </Block>
        {appointment.when ? (
          <ParagraphSmall
            marginTop="scale300"
            marginBottom="0"
            color="contentSecondary"
            data-testid={`${testIdentifier}-when`}
          >
            {appointment.when}
          </ParagraphSmall>
        ) : null}
        {place ? (
          <ParagraphXSmall
            marginTop="scale100"
            marginBottom="0"
            color="contentTertiary"
            data-testid={`${testIdentifier}-place`}
          >
            {place}
          </ParagraphXSmall>
        ) : null}
        <Block marginTop="scale600">
          <Button
            kind={BUTTON_KIND.secondary}
            size={BUTTON_SIZE.compact}
            aria-label={`Details & preparation: ${appointment.title}`}
            onClick={() => onViewVisit(appointment.identifier)}
            data-testid={`${testIdentifier}-view`}
          >
            Details &amp; preparation
          </Button>
        </Block>
      </Card>
    </Block>
  );
};

const AppointmentList: FC<AppointmentListProperties> = ({
  onViewVisit,
  tab,
}) => (
  <RecordListTabContent tab={tab}>
    {(appointments) => (
      <Block
        as="ul"
        display="grid"
        gridGap="scale600"
        margin="0"
        padding="0"
        data-testid={`${tab.key}-list`}
      >
        {appointments.map((appointment) => (
          <AppointmentCard
            key={appointment.identifier}
            appointment={appointment}
            onViewVisit={onViewVisit}
            testIdentifier={`${tab.key}-record`}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default AppointmentList;
