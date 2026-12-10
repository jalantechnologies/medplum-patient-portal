import { FormControl } from "baseui/form-control";
import { useId, type FC, type RefObject } from "react";
import { Controller } from "react-hook-form";

import type { FamilyCareRequestControl } from "./family-care-request-form.hook";
import RelationshipChoices from "./relationship-choices";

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
          <RelationshipChoices
            hasError={Boolean(fieldState.error)}
            inputReference={inputReference}
            isDisabled={isDisabled}
            labelIdentifier={labelIdentifier}
            name={field.name}
            onChange={field.onChange}
            value={field.value}
          />
        </FormControl>
      )}
    />
  );
};

export default RelationshipField;
