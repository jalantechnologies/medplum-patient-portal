import { Radio, RadioGroup } from "baseui/radio";
import type { FC, RefObject } from "react";

import { RELATIONSHIP_CHOICES } from "./family-care-request-form.hook";

interface RelationshipChoicesProperties {
  hasError: boolean;
  inputReference: RefObject<HTMLInputElement>;
  isDisabled: boolean;
  labelIdentifier: string;
  name: string;
  onChange: (value: string) => void;
  value: string | undefined;
}

const RelationshipChoices: FC<RelationshipChoicesProperties> = ({
  hasError,
  inputReference,
  isDisabled,
  labelIdentifier,
  name,
  onChange,
  value,
}) => (
  <RadioGroup
    name={name}
    value={value ?? ""}
    onChange={(event) => onChange(event.currentTarget.value)}
    error={hasError}
    disabled={isDisabled}
    aria-labelledby={labelIdentifier}
    overrides={{
      RadioGroupRoot: { props: { "data-testid": "family-care-relationship" } },
    }}
  >
    {RELATIONSHIP_CHOICES.map((choice, index) => (
      <Radio
        key={choice.value}
        value={choice.value}
        inputRef={index === 0 ? inputReference : undefined}
        overrides={{
          Input: {
            props: {
              "data-testid": `family-care-relationship-${choice.value}`,
            },
          },
        }}
      >
        {choice.label}
      </Radio>
    ))}
  </RadioGroup>
);

export default RelationshipChoices;
