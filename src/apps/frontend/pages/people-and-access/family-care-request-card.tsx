import { Block } from "baseui/block";
import { Card } from "baseui/card";
import { KIND as TAG_KIND } from "baseui/tag";
import type { FC } from "react";

import { RecordCardHeader } from "../../components";
import CardDetail from "./card-detail";
import type { FamilyCareRequestSummary } from "./family-member-summary";

interface FamilyCareRequestCardProperties {
  request: FamilyCareRequestSummary;
}

const WAITING_REQUEST_TAG = {
  kind: TAG_KIND.warning,
  label: "Waiting for review",
  testIdentifier: "family-care-request-status",
};

const DECLINED_REQUEST_TAG = {
  kind: TAG_KIND.negative,
  label: "Not approved",
  testIdentifier: "family-care-request-status",
};

const FamilyCareRequestCard: FC<FamilyCareRequestCardProperties> = ({
  request,
}) => (
  <Block as="li" display="block" data-testid="family-care-request">
    <Card>
      <RecordCardHeader
        byline=""
        headingLevel="h3"
        isCompact
        tags={[request.isDeclined ? DECLINED_REQUEST_TAG : WAITING_REQUEST_TAG]}
        testIdentifier="family-care-request"
        title={`${request.name} · ${request.relationship}`}
      />
      <CardDetail testIdentifier="family-care-request-detail">
        {request.isDeclined
          ? "The clinic did not approve this request, so no record opens. Contact the clinic to ask why or to ask again."
          : "No record opens until the clinic checks your identity and authority and approves the request."}
      </CardDetail>
      {request.sent ? (
        <CardDetail testIdentifier="family-care-request-sent">
          {request.sent}
        </CardDetail>
      ) : null}
    </Card>
  </Block>
);

export default FamilyCareRequestCard;
