import { Accordion, Panel } from "baseui/accordion";
import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

const ACCESS_RULES = [
  {
    key: "booking-help",
    title: "Helping with booking is separate from access to the record",
    text: "Access to a family member's record lets you read their health information. Helping with their appointments is a separate matter for the clinic, and one does not bring the other.",
  },
  {
    key: "adult-permission",
    title: "An adult controls permission to their own record",
    text: "A spouse, a partner or an adult child needs the adult's own permission, or legal authority such as a healthcare power of attorney, before their record opens. The access can be limited, can end on a date and can be taken back.",
  },
  {
    key: "minor-context",
    title: "A child's access depends on context",
    text: "What a parent may see depends on state law, the child's age, the kind of care and the clinic's policy. Care a minor may consent to on their own, and confidential services, can be kept from a parent. There is no single age at which this changes everywhere.",
  },
] as const;

const AccessRules: FC = () => (
  <Block
    as="section"
    aria-labelledby="access-rules-heading"
    marginTop="scale1000"
  >
    <HeadingSmall
      as="h2"
      id="access-rules-heading"
      marginTop="0"
      marginBottom="scale600"
    >
      Access rules
    </HeadingSmall>
    <Accordion>
      {ACCESS_RULES.map(({ key, text, title }) => (
        <Panel
          key={key}
          title={title}
          overrides={{
            Header: { props: { "data-testid": `access-rule-${key}` } },
            Content: { props: { "data-testid": `access-rule-${key}-text` } },
          }}
        >
          <ParagraphSmall margin="0">{text}</ParagraphSmall>
        </Panel>
      ))}
    </Accordion>
  </Block>
);

export default AccessRules;
