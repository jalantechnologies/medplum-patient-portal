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
import type { FC } from "react";

import { RecordCardHeader } from "../../components";
import type { FamilyAccessLevel } from "../../types";
import CardDetail from "./card-detail";
import type { FamilyMemberSummary } from "./family-member-summary";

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

const listTags = (familyMember: FamilyMemberSummary, isOpen: boolean) => [
  {
    kind: ACCESS_TAG_KIND[familyMember.access.level],
    label: familyMember.access.status,
    testIdentifier: "family-member-status",
  },
  ...(isOpen ? [OPEN_RECORD_TAG] : []),
];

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
        tags={listTags(familyMember, isOpen)}
        testIdentifier="family-member"
        title={`${familyMember.name} · ${familyMember.relationship}`}
      />
      <CardDetail testIdentifier="family-member-basis">
        Basis: {familyMember.basis}
      </CardDetail>
      <CardDetail testIdentifier="family-member-coverage">
        {familyMember.access.coverage}
      </CardDetail>
      <CardDetail testIdentifier="family-member-access-end">
        {familyMember.accessEnd}
      </CardDetail>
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

export default FamilyMemberCard;
