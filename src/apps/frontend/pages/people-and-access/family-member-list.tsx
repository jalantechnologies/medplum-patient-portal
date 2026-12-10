import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import FamilyCareRequestCard from "./family-care-request-card";
import FamilyMemberCard from "./family-member-card";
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
        <FamilyCareRequestCard key={request.identifier} request={request} />
      ))}
    </Block>
  );

export default FamilyMemberList;
