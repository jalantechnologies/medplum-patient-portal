import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import FamilyMemberList from "./family-member-list";
import FamilyMembersError from "./family-members-error";
import useFamilyMembers from "./family-members.hook";
import useOpenRecord from "./open-record.hook";

const FamilyMembersSection: FC = () => {
  const {
    familyMembers,
    familyMembersHeadingReference,
    hasAccessFailed,
    hasAnswers,
    requests,
    retryAccess,
  } = useFamilyMembers();
  const { openRecord, openRecordIdentifier } = useOpenRecord();

  return (
    <Block
      as="section"
      aria-labelledby="family-members-heading"
      marginTop="scale1000"
    >
      <HeadingSmall
        ref={familyMembersHeadingReference}
        tabIndex={-1}
        as="h2"
        id="family-members-heading"
        marginTop="0"
        marginBottom="scale600"
      >
        Family members
      </HeadingSmall>
      {hasAccessFailed ? (
        <FamilyMembersError onRetry={() => void retryAccess()} />
      ) : null}
      {hasAnswers ? (
        <FamilyMemberList
          familyMembers={familyMembers}
          onOpenRecord={openRecord}
          openRecordIdentifier={openRecordIdentifier}
          requests={requests}
        />
      ) : hasAccessFailed ? null : (
        <ParagraphSmall
          margin="0"
          color="contentSecondary"
          data-testid="family-members-loading"
        >
          Loading…
        </ParagraphSmall>
      )}
    </Block>
  );
};

export default FamilyMembersSection;
