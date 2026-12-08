import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { Card } from "baseui/card";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import { LabelMedium, ParagraphSmall } from "baseui/typography";
import type { FC, PropsWithChildren } from "react";

import type {
  FamilyCareRequestSummary,
  FamilyMemberSummary,
} from "./family-member-summary";

interface FamilyMemberListProperties {
  familyMembers: FamilyMemberSummary[];
  onOpenRecord: (patient: WithId<Patient>) => void;
  requests: FamilyCareRequestSummary[];
}

interface FamilyMemberCardProperties {
  familyMember: FamilyMemberSummary;
  onOpenRecord: (patient: WithId<Patient>) => void;
}

interface CardHeaderProperties {
  status: string;
  statusKind: (typeof TAG_KIND)[keyof typeof TAG_KIND];
  testIdentifier: string;
  title: string;
}

const CardHeader: FC<CardHeaderProperties> = ({
  status,
  statusKind,
  testIdentifier,
  title,
}) => (
  <Block
    display="flex"
    flexWrap
    alignItems="flex-start"
    justifyContent="space-between"
    gridGap="scale300"
  >
    <LabelMedium as="h3" margin="0" data-testid={`${testIdentifier}-name`}>
      {title}
    </LabelMedium>
    <Tag
      closeable={false}
      kind={statusKind}
      size={TAG_SIZE.small}
      overrides={{
        Root: { props: { "data-testid": `${testIdentifier}-status` } },
      }}
    >
      {status}
    </Tag>
  </Block>
);

const CardLine: FC<PropsWithChildren<{ testIdentifier: string }>> = ({
  children,
  testIdentifier,
}) => (
  <ParagraphSmall
    marginTop="scale100"
    marginBottom="0"
    color="contentSecondary"
    data-testid={testIdentifier}
  >
    {children}
  </ParagraphSmall>
);

const FamilyMemberCard: FC<FamilyMemberCardProperties> = ({
  familyMember,
  onOpenRecord,
}) => (
  <Block as="li" display="block" data-testid="family-member">
    <Card>
      <CardHeader
        status={familyMember.isLimited ? "Limited access" : "Full access"}
        statusKind={TAG_KIND.neutral}
        testIdentifier="family-member"
        title={`${familyMember.name} · ${familyMember.relationship}`}
      />
      <CardLine testIdentifier="family-member-basis">
        Basis: {familyMember.basis}
      </CardLine>
      <CardLine testIdentifier="family-member-coverage">
        {familyMember.covers}. {familyMember.leavesOut}.
      </CardLine>
      <CardLine testIdentifier="family-member-access-end">
        {familyMember.accessEnd}
      </CardLine>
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
    </Card>
  </Block>
);

const RequestCard: FC<{ request: FamilyCareRequestSummary }> = ({
  request,
}) => (
  <Block as="li" display="block" data-testid="family-care-request">
    <Card>
      <CardHeader
        status="Waiting for review"
        statusKind={TAG_KIND.warning}
        testIdentifier="family-care-request"
        title={`${request.name} · ${request.relationship}`}
      />
      <CardLine testIdentifier="family-care-request-detail">
        No record opens until the clinic checks your identity and authority and
        approves the request.
      </CardLine>
      {request.sent ? (
        <CardLine testIdentifier="family-care-request-sent">
          {request.sent}
        </CardLine>
      ) : null}
    </Card>
  </Block>
);

const FamilyMemberList: FC<FamilyMemberListProperties> = ({
  familyMembers,
  onOpenRecord,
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
          onOpenRecord={onOpenRecord}
        />
      ))}
      {requests.map((request) => (
        <RequestCard key={request.identifier} request={request} />
      ))}
    </Block>
  );

export default FamilyMemberList;
