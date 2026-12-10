import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { FactValue, RecordRow, RouterLink } from "../../components";
import routes, {
  CARE_PLANS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import { useRecordAddress } from "../../hooks";
import type { CarePlanSummary } from "../../types";

const buildCarePlanPath = ({
  identifier,
  isCurrent,
}: Pick<CarePlanSummary, "identifier" | "isCurrent">): string => {
  const search = new URLSearchParams();
  search.set(
    ROUTE_SEARCH_PARAMETER.TAB,
    isCurrent ? CARE_PLANS_TAB.CURRENT.key : CARE_PLANS_TAB.PAST.key,
  );
  search.set(ROUTE_SEARCH_PARAMETER.PLAN, identifier);
  return `${routes.CARE_PLANS}?${search}`;
};

interface CurrentCareProperties {
  carePlans: CarePlanSummary[];
  hasFailed: boolean;
  isLoading: boolean;
}

interface CurrentCarePlanRowProperties {
  carePlan: CarePlanSummary;
}

const CurrentCarePlanRow: FC<CurrentCarePlanRowProperties> = ({ carePlan }) => {
  const { entryState } = useRecordAddress();
  return (
    <RecordRow
      author={carePlan.author}
      date={carePlan.date}
      source={carePlan.source}
      status={carePlan.status}
      testIdentifier="current-care-plan"
      title={carePlan.title}
    >
      <Button
        href={buildCarePlanPath(carePlan)}
        kind={KIND.tertiary}
        size={SIZE.compact}
        aria-label={`View record: ${carePlan.title}`}
        overrides={{
          BaseButton: { props: { $as: RouterLink, state: entryState } },
        }}
        data-testid="current-care-plan-view"
      >
        View record
      </Button>
    </RecordRow>
  );
};

const CurrentCare: FC<CurrentCareProperties> = ({
  carePlans,
  hasFailed,
  isLoading,
}) => (
  <Block
    as="section"
    aria-labelledby="current-care-heading"
    data-testid="current-care-section"
  >
    <HeadingSmall
      as="h2"
      id="current-care-heading"
      marginTop="0"
      marginBottom="scale300"
    >
      Current care
    </HeadingSmall>
    <FactValue
      hasFailed={hasFailed}
      isLoading={isLoading}
      testIdentifier="current-care"
    >
      {carePlans.length > 0 ? (
        <Block as="ul" margin="0" padding="0" data-testid="current-care-list">
          {carePlans.map((carePlan) => (
            <CurrentCarePlanRow key={carePlan.identifier} carePlan={carePlan} />
          ))}
        </Block>
      ) : (
        <ParagraphSmall
          margin="0"
          color="contentSecondary"
          data-testid="current-care-empty"
        >
          No care plans available
        </ParagraphSmall>
      )}
    </FactValue>
  </Block>
);

export default CurrentCare;
