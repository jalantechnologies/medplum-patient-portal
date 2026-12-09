import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import { useId, type FC, type RefObject } from "react";
import { Controller } from "react-hook-form";

import type { FamilyCareRequestControl } from "./family-care-request-form.hook";

interface BirthDateFieldProperties {
  control: FamilyCareRequestControl;
  inputReference: RefObject<HTMLInputElement>;
  isDisabled: boolean;
}

const BirthDateField: FC<BirthDateFieldProperties> = ({
  control,
  inputReference,
  isDisabled,
}) => {
  const inputIdentifier = useId();

  return (
    <Controller
      name="birthDate"
      control={control}
      render={({ field, fieldState }) => (
        <FormControl
          label="Their date of birth"
          htmlFor={inputIdentifier}
          caption={fieldState.error?.message}
          error={Boolean(fieldState.error)}
          overrides={{
            Caption: {
              props: { "data-testid": "family-care-birth-date-error" },
            },
          }}
        >
          <Input
            id={inputIdentifier}
            name={field.name}
            type="date"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            disabled={isDisabled}
            inputRef={inputReference}
            overrides={{
              Input: { props: { "data-testid": "family-care-birth-date" } },
            }}
          />
        </FormControl>
      )}
    />
  );
};

export default BirthDateField;
