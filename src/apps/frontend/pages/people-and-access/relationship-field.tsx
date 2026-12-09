import { FormControl } from "baseui/form-control";
import { Radio, RadioGroup } from "baseui/radio";
import { useId, type FC, type RefObject } from "react";
import { Controller } from "react-hook-form";

import {
  RELATIONSHIP_CHOICES,
  type FamilyCareRequestControl,
} from "./family-care-request-form.hook";

interface RelationshipFieldProperties {
  control: FamilyCareRequestControl;
  inputReference: RefObject<HTMLInputElement>;
  isDisabled: boolean;
}

const RelationshipField: FC<RelationshipFieldProperties> = ({
  control,
  inputReference,
  isDisabled,
}) => {
  const labelIdentifier = useId();

  return (
    <Controller
      name="relationship"
      control={control}
      render={({ field, fieldState }) => (
        <FormControl
          label={<span id={labelIdentifier}>Who is the person?</span>}
          caption={fieldState.error?.message}
          error={Boolean(fieldState.error)}
          overrides={{
            Caption: {
              props: { "data-testid": "family-care-relationship-error" },
            },
          }}
        >
          <RadioGroup
            name={field.name}
            value={field.value ?? ""}
            onChange={(event) => field.onChange(event.currentTarget.value)}
            error={Boolean(fieldState.error)}
            disabled={isDisabled}
            aria-labelledby={labelIdentifier}
            overrides={{
              RadioGroupRoot: {
                props: { "data-testid": "family-care-relationship" },
              },
            }}
          >
            {RELATIONSHIP_CHOICES.map(({ label, value }, index) => (
              <Radio
                key={value}
                value={value}
                inputRef={index === 0 ? inputReference : undefined}
                overrides={{
                  Input: {
                    props: {
                      "data-testid": `family-care-relationship-${value}`,
                    },
                  },
                }}
              >
                {label}
              </Radio>
            ))}
          </RadioGroup>
        </FormControl>
      )}
    />
  );
};

export default RelationshipField;
