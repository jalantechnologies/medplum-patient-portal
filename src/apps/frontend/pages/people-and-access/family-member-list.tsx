import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { Card } from "baseui/card";
import { KIND as TAG_KIND } from "baseui/tag";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordCardHeader } from "../../components";
import type { FamilyAccessLevel } from "../../types";
import type {
  FamilyCareRequestSummary,
  FamilyMemberSummary,
} from "./family-member-summary";

interface FamilyMemberListProperties {
  familyMembers: FamilyMemberSummary[];
  onOpenRecord: (patient: WithId<Patient>) => void;
  openRecordIdentifier: string | undefined;
  requests: FamilyCareRequestSummary[];
}

interface FamilyMemberCardProperties {
  familyMember: FamilyMemberSummary;
  isOpen: boolean;
  onOpenRecord: (patient: WithId<Patient>) => void;
}

const ACCESS_TAG_KIND: Record<
  FamilyAccessLevel,
  (typeof TAG_KIND)[keyof typeof TAG_KIND]
> = {
  full: TAG_KIND.neutral,
  limited: TAG_KIND.neutral,
  unrecorded: TAG_KIND.warning,
};

const OPEN_RECORD_TAG = {
  label: "Open now",
  testIdentifier: "family-member-open",
};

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

const FamilyMemberCard: FC<FamilyMemberCardProperties> = ({
  familyMember,
  isOpen,
  onOpenRecord,
}) => (
  <Block as="li" display="block" data-testid="family-member">
    <Card>
      <RecordCardHeader
        byline=""
        headingLevel="h3"
        isCompact
        tags={[
          {
            kind: ACCESS_TAG_KIND[familyMember.access.level],
            label: familyMember.access.status,
            testIdentifier: "family-member-status",
          },
          ...(isOpen ? [OPEN_RECORD_TAG] : []),
        ]}
        testIdentifier="family-member"
        title={`${familyMember.name} · ${familyMember.relationship}`}
      />
      <ParagraphSmall
        marginTop="scale100"
        marginBottom="0"
        color="contentSecondary"
        data-testid="family-member-basis"
      >
        Basis: {familyMember.basis}
      </ParagraphSmall>
      <ParagraphSmall
        marginTop="scale100"
        marginBottom="0"
        color="contentSecondary"
        data-testid="family-member-coverage"
      >
        {familyMember.access.coverage}
      </ParagraphSmall>
      <ParagraphSmall
        marginTop="scale100"
        marginBottom="0"
        color="contentSecondary"
        data-testid="family-member-access-end"
      >
        {familyMember.accessEnd}
      </ParagraphSmall>
      {isOpen ? null : (
        <Block marginTop="scale600">
          <Button
            kind={BUTTON_KIND.secondary}
            size={BUTTON_SIZE.compact}
            aria-label={`Open record: ${familyMember.name}`}
            onClick={() => onOpenRecord(familyMember.patient)}
            data-testid="family-member-open-record"
          >
            Open record
          </Button>
        </Block>
      )}
    </Card>
  </Block>
);

const RequestCard: FC<{ request: FamilyCareRequestSummary }> = ({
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
      <ParagraphSmall
        marginTop="scale100"
        marginBottom="0"
        color="contentSecondary"
        data-testid="family-care-request-detail"
      >
        {request.isDeclined
          ? "The clinic did not approve this request, so no record opens. Contact the clinic to ask why or to ask again."
          : "No record opens until the clinic checks your identity and authority and approves the request."}
      </ParagraphSmall>
      {request.sent ? (
        <ParagraphSmall
          marginTop="scale100"
          marginBottom="0"
          color="contentSecondary"
          data-testid="family-care-request-sent"
        >
          {request.sent}
        </ParagraphSmall>
      ) : null}
    </Card>
  </Block>
);

const FamilyMemberList: FC<FamilyMemberListProperties> = ({
  familyMembers,
  onOpenRecord,
  openRecordIdentifier,
  requests,
}) =>
  familyMembers.length === 0 && requests.length === 0 ? (
    <ParagraphSmall
      margin="0"
      color="contentSecondary"
      data-testid="family-members-empty"
    >
      No family member's record opens from this account yet. To help with a
      child's, a parent's or a spouse's or partner's care, choose "Manage family
      care" and say who the person is. The clinic checks your identity and your
      authority before their record opens here.
    </ParagraphSmall>
  ) : (
    <Block
      as="ul"
      display="grid"
      gridGap="scale600"
      margin="0"
      padding="0"
      data-testid="family-members"
    >
      {familyMembers.map((familyMember) => (
        <FamilyMemberCard
          key={familyMember.patient.id}
          familyMember={familyMember}
          isOpen={familyMember.patient.id === openRecordIdentifier}
          onOpenRecord={onOpenRecord}
        />
      ))}
      {requests.map((request) => (
        <RequestCard key={request.identifier} request={request} />
      ))}
    </Block>
  );

export default FamilyMemberList;
