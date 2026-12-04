import { Block } from "baseui/block";
import { Card } from "baseui/card";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import {
  HealthRecordNoteParagraph,
  RecordDetail,
  RecordListTabContent,
} from "../../components";
import type { RecordListTab } from "../../types";
import { joinDetails, omitRepeatedDetail } from "../../utilities";
import RecordCardHeader from "./record-card-header";
import type { ServiceRequestSummary } from "./service-request-summary";

interface ServiceRequestListProperties {
  tab: RecordListTab<ServiceRequestSummary>;
}

interface ServiceRequestCardProperties {
  serviceRequest: ServiceRequestSummary;
  testIdentifier: string;
}

const ServiceRequestDetails: FC<ServiceRequestCardProperties> = ({
  serviceRequest,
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
    <RecordDetail label="Requested" value={serviceRequest.requested} />
    <RecordDetail label="When" value={serviceRequest.occurrence} />
    <RecordDetail label="Performed by" value={serviceRequest.performers} />
    <RecordDetail label="Reason" value={serviceRequest.reasons} />
    <RecordDetail label="Source" value={serviceRequest.source} />
    <RecordDetail label="Received" value={serviceRequest.received} />
  </Block>
);

const ServiceRequestCard: FC<ServiceRequestCardProperties> = ({
  serviceRequest,
  testIdentifier,
}) => (
  <Block as="li" display="block" data-testid={testIdentifier}>
    <Card>
      <RecordCardHeader
        byline={joinDetails(
          serviceRequest.source,
          omitRepeatedDetail(serviceRequest.requester, serviceRequest.source),
        )}
        isCompact
        tags={[
          {
            label: serviceRequest.status,
            testIdentifier: `${testIdentifier}-status`,
          },
        ]}
        testIdentifier={testIdentifier}
        title={serviceRequest.title}
      />
      {serviceRequest.instruction ? (
        <ParagraphSmall
          marginBottom="0"
          whiteSpace="pre-line"
          data-testid={`${testIdentifier}-instruction`}
        >
          {serviceRequest.instruction}
        </ParagraphSmall>
      ) : null}
      <Block marginTop="scale600">
        <ServiceRequestDetails
          serviceRequest={serviceRequest}
          testIdentifier={testIdentifier}
        />
      </Block>
      {serviceRequest.notes.map((note, index) => (
        <HealthRecordNoteParagraph key={index} note={note} />
      ))}
    </Card>
  </Block>
);

const ServiceRequestList: FC<ServiceRequestListProperties> = ({ tab }) => (
  <RecordListTabContent tab={tab}>
    {(serviceRequests) => (
      <Block
        as="ul"
        display="grid"
        gridGap="scale600"
        margin="0"
        padding="0"
        data-testid={`${tab.key}-list`}
      >
        {serviceRequests.map((serviceRequest) => (
          <ServiceRequestCard
            key={serviceRequest.identifier}
            serviceRequest={serviceRequest}
            testIdentifier={`${tab.key}-record`}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default ServiceRequestList;
