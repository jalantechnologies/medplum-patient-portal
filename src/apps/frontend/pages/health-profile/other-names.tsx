import { Accordion, Panel } from "baseui/accordion";
import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import useOtherNames from "./other-names.hook";

const OtherNames: FC = () => {
  const otherNames = useOtherNames();
  const { objectPronoun, possessivePronoun } = useRecordOwner();

  if (otherNames.length === 0) {
    return null;
  }
  return (
    <Block marginTop="scale600">
      <Accordion>
        <Panel
          title={`Other names on ${possessivePronoun} record`}
          overrides={{
            Header: { props: { "data-testid": "other-names-toggle" } },
            Content: { props: { "data-testid": "other-names" } },
          }}
        >
          <ParagraphSmall marginTop="0" color="contentSecondary">
            Some of {possessivePronoun} clinics recorded {objectPronoun} under
            these names.
          </ParagraphSmall>
          <Block as="ul" marginTop="scale300" marginBottom="0">
            {otherNames.map((otherName) => (
              <ParagraphSmall
                as="li"
                key={otherName}
                margin="0"
                data-testid="other-name"
              >
                {otherName}
              </ParagraphSmall>
            ))}
          </Block>
        </Panel>
      </Accordion>
    </Block>
  );
};

export default OtherNames;
