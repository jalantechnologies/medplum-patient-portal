import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { KIND as BUTTON_KIND } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import {
  Modal,
  ModalBody,
  ModalButton,
  ModalFooter,
  ModalHeader,
  ROLE,
  SIZE as MODAL_SIZE,
} from "baseui/modal";
import { Radio, RadioGroup } from "baseui/radio";
import { ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";
import { Controller } from "react-hook-form";

import useFamilyCareRequestForm, {
  RELATIONSHIP_CHOICES,
} from "./family-care-request-form.hook";

interface FamilyCareRequestDialogProperties {
  isOpen: boolean;
  onClose: () => void;
  onSent: () => void;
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

const FamilyCareRequestDialog: FC<FamilyCareRequestDialogProperties> = ({
  isOpen,
  onClose,
  onSent,
}) => {
  const formIdentifier = useId();
  const relationshipLabelIdentifier = `${formIdentifier}-relationship`;
  const {
    control,
    isSendingRequest,
    requestError,
    resetRequest,
    submitRequest,
  } = useFamilyCareRequestForm(onSent);

  const closeDialog = () => {
    resetRequest();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeDialog}
      role={ROLE.dialog}
      size={MODAL_SIZE.default}
      overrides={{
        Dialog: {
          props: {
            "aria-label": "Manage family care",
            "data-testid": "family-care-dialog",
          },
        },
      }}
    >
      <form onSubmit={submitRequest} noValidate>
        <ModalHeader>Manage family care</ModalHeader>
        <ModalBody>
          <ParagraphSmall marginTop="0" data-testid="family-care-explanation">
            Ask the clinic for access to a family member's record: a child's, a
            parent's, or a spouse's or partner's.
          </ParagraphSmall>
          <ParagraphSmall data-testid="family-care-authority">
            Access depends on legal authority, state law, the person's age and
            the kind of information. An adult controls permission to their own
            record. The clinic checks your identity and your authority first,
            and no record opens until it approves.
          </ParagraphSmall>
          {requestError ? (
            <Block role="alert" data-testid="family-care-error">
              <Banner
                kind={BANNER_KIND.negative}
                overrides={{
                  Root: { props: { "aria-label": "Request error" } },
                }}
              >
                {requestError}
              </Banner>
            </Block>
          ) : null}
          <Controller
            name="relationship"
            control={control}
            render={({ field, fieldState }) => (
              <FormControl
                label={
                  <span id={relationshipLabelIdentifier}>
                    Who is the person?
                  </span>
                }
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
                  onChange={(event) =>
                    field.onChange(event.currentTarget.value)
                  }
                  error={Boolean(fieldState.error)}
                  disabled={isSendingRequest}
                  aria-labelledby={relationshipLabelIdentifier}
                  overrides={{
                    RadioGroupRoot: {
                      props: { "data-testid": "family-care-relationship" },
                    },
                  }}
                >
                  {RELATIONSHIP_CHOICES.map(({ label, value }) => (
                    <Radio
                      key={value}
                      value={value}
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
          {NAME_FIELDS.map(({ label, name, testIdentifier }) => (
            <Controller
              key={name}
              name={name}
              control={control}
              render={({ field, fieldState }) => (
                <FormControl
                  label={label}
                  htmlFor={`${formIdentifier}-${name}`}
                  caption={fieldState.error?.message}
                  error={Boolean(fieldState.error)}
                  overrides={{
                    Caption: {
                      props: { "data-testid": `${testIdentifier}-error` },
                    },
                  }}
                >
                  <Input
                    id={`${formIdentifier}-${name}`}
                    name={field.name}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={isSendingRequest}
                    overrides={{
                      Input: { props: { "data-testid": testIdentifier } },
                    }}
                  />
                </FormControl>
              )}
            />
          ))}
          <Controller
            name="birthDate"
            control={control}
            render={({ field, fieldState }) => (
              <FormControl
                label="Their date of birth"
                htmlFor={`${formIdentifier}-birth-date`}
                caption={fieldState.error?.message}
                error={Boolean(fieldState.error)}
                overrides={{
                  Caption: {
                    props: { "data-testid": "family-care-birth-date-error" },
                  },
                }}
              >
                <Input
                  id={`${formIdentifier}-birth-date`}
                  name={field.name}
                  type="date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={isSendingRequest}
                  overrides={{
                    Input: {
                      props: { "data-testid": "family-care-birth-date" },
                    },
                  }}
                />
              </FormControl>
            )}
          />
        </ModalBody>
        <ModalFooter>
          <ModalButton
            type="button"
            kind={BUTTON_KIND.tertiary}
            onClick={closeDialog}
            data-testid="family-care-cancel"
          >
            Cancel
          </ModalButton>
          <ModalButton
            type="submit"
            isLoading={isSendingRequest}
            data-testid="family-care-send"
          >
            Send request
          </ModalButton>
        </ModalFooter>
      </form>
    </Modal>
  );
};

export default FamilyCareRequestDialog;
