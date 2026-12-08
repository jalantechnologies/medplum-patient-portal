import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { DetailRow, RouterLink } from "../../components";
import routes from "../../constants/routes";

interface HealthProfileSectionProperties {
  isAccountRecord: boolean;
}

const HealthProfileSection: FC<HealthProfileSectionProperties> = ({
  isAccountRecord,
}) => (
  <Block
    as="section"
    aria-labelledby="health-profile-section-heading"
    data-testid="health-profile-section"
  >
    <Block
      display="flex"
      flexWrap
      alignItems="center"
      justifyContent="space-between"
      gridGap="scale300"
    >
      <HeadingSmall
        as="h2"
        id="health-profile-section-heading"
        margin="0"
        data-testid="health-profile-section-title"
      >
        {isAccountRecord ? "Your health profile" : "Health profile"}
      </HeadingSmall>
      <Button
        href={routes.HEALTH_PROFILE}
        kind={KIND.tertiary}
        size={SIZE.compact}
        overrides={{ BaseButton: { props: { $as: RouterLink } } }}
        data-testid="health-profile-section-view-profile"
      >
        View profile
      </Button>
    </Block>
    <DetailRow
      title="Conditions, allergies, medicines, and measurements"
      details={
        <ParagraphSmall margin="0" color="contentSecondary">
          A summary of available information, with direct access to each record
          type.
        </ParagraphSmall>
      }
    >
      <Button
        href={routes.HEALTH_RECORDS}
        kind={KIND.secondary}
        size={SIZE.compact}
        overrides={{ BaseButton: { props: { $as: RouterLink } } }}
        data-testid="health-profile-section-browse-records"
      >
        Browse records
      </Button>
    </DetailRow>
  </Block>
);

export default HealthProfileSection;
