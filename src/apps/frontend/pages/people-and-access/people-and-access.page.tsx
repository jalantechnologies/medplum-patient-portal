import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { Button, SIZE } from "baseui/button";
import { StyledDivider } from "baseui/divider";
import { HeadingMedium, HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import AccessRules from "./access-rules";
import AccountOwnerCard from "./account-owner-card";
import FamilyCareRequestDialog from "./family-care-request-dialog";
import FamilyMemberList from "./family-member-list";
import { UNNAMED_PERSON } from "./family-member-summary";
import usePeopleAndAccess from "./people-and-access.hook";

const PeopleAndAccess: FC = () => {
  const { accountOwner } = useRecordOwner();
  const {
    accessError,
    closeRequestDialog,
    familyMembers,
    finishRequest,
    hasAnswers,
    hasSentRequest,
    isRequestDialogOpen,
    familyMembersHeadingReference,
    openRecord,
    openRecordIdentifier,
    openRequestDialog,
    requests,
    retryAccess,
  } = usePeopleAndAccess();

  return (
    <Block data-testid="people-and-access">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="people-and-access-account-owner"
      >
        {accountOwner.fullName
          ? `Your account · ${accountOwner.fullName}`
          : "Your account"}
      </ParagraphSmall>
      <HeadingMedium
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="people-and-access-title"
      >
        People & access
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="people-and-access-description"
      >
        The account owner, the patient, and the people helping with care are
        kept separate.
      </ParagraphSmall>
      <AccountOwnerCard fullName={accountOwner.fullName || UNNAMED_PERSON} />
      <Block as={StyledDivider} margin="0" />
      <Block marginTop="scale600">
        <Button
          size={SIZE.compact}
          onClick={openRequestDialog}
          data-testid="manage-family-care"
        >
          Manage family care
        </Button>
      </Block>
      <Block role="status" data-testid="family-care-request-status-message">
        {hasSentRequest ? (
          <ParagraphSmall
            marginBottom="0"
            data-testid="family-care-request-sent-message"
          >
            Your request was sent. The clinic reviews it before any record
            opens.
          </ParagraphSmall>
        ) : null}
      </Block>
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
        {accessError ? (
          <Block role="alert" data-testid="family-members-error">
            <Banner
              kind={BANNER_KIND.negative}
              action={{ label: "Try again", onClick: () => void retryAccess() }}
              overrides={{
                Root: { props: { "aria-label": "Family members error" } },
              }}
            >
              Could not load the records this account can open.
            </Banner>
          </Block>
        ) : null}
        {hasAnswers ? (
          <FamilyMemberList
            familyMembers={familyMembers}
            onOpenRecord={openRecord}
            openRecordIdentifier={openRecordIdentifier}
            requests={requests}
          />
        ) : !accessError ? (
          <ParagraphSmall
            margin="0"
            color="contentSecondary"
            data-testid="family-members-loading"
          >
            Loading…
          </ParagraphSmall>
        ) : null}
      </Block>
      <AccessRules />
      <FamilyCareRequestDialog
        isOpen={isRequestDialogOpen}
        onClose={closeRequestDialog}
        onSent={finishRequest}
      />
    </Block>
  );
};

export default PeopleAndAccess;
