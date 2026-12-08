import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import { useId, type FC, type RefObject } from "react";
import { Controller } from "react-hook-form";

import type { FamilyCareRequestControl } from "./family-care-request-form.hook";

interface PersonNameFieldsProperties {
  control: FamilyCareRequestControl;
  inputReferences: Record<
    "firstName" | "lastName",
    RefObject<HTMLInputElement>
  >;
  isDisabled: boolean;
}

const NAME_FIELDS = [
  {
    name: "firstName",
    label: "Their first name",
    testIdentifier: "family-care-first-name",
  },
  {
    name: "lastName",
    label: "Their last name",
    testIdentifier: "family-care-last-name",
  },
] as const;

const PersonNameFields: FC<PersonNameFieldsProperties> = ({
  control,
  inputReferences,
  isDisabled,
}) => {
  const fieldIdentifier = useId();

  return (
    <>
      {NAME_FIELDS.map(({ label, name, testIdentifier }) => (
        <Controller
          key={name}
          name={name}
          control={control}
          render={({ field, fieldState }) => (
            <FormControl
              label={label}
              htmlFor={`${fieldIdentifier}-${name}`}
              caption={fieldState.error?.message}
              error={Boolean(fieldState.error)}
              overrides={{
                Caption: {
                  props: { "data-testid": `${testIdentifier}-error` },
                },
              }}
            >
              <Input
                id={`${fieldIdentifier}-${name}`}
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                disabled={isDisabled}
                inputRef={inputReferences[name]}
                overrides={{
                  Input: { props: { "data-testid": testIdentifier } },
                }}
              />
            </FormControl>
          )}
        />
      ))}
    </>
  );
};

export default PersonNameFields;
