import { zodResolver } from "@hookform/resolvers/zod";
import { createRef, useState } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import { z } from "zod";

import { useFamilyCareContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  FamilyCareRequest,
  FamilyRelationship,
} from "../../types";
import { formatCalendarDate } from "../../utilities";

export const RELATIONSHIP_CHOICES = [
  { value: "child", label: "A child" },
  { value: "parent", label: "A parent" },
  { value: "spouse-or-partner", label: "A spouse or partner" },
  { value: "another-adult", label: "Another adult" },
] as const satisfies readonly { label: string; value: FamilyRelationship }[];

const familyCareRequestSchema = z.object({
  relationship: z.enum(
    RELATIONSHIP_CHOICES.map(({ value }) => value),
    { error: "Choose who the person is" },
  ),
  firstName: z.string().trim().min(1, { error: "Enter their first name" }),
  lastName: z.string().trim().min(1, { error: "Enter their last name" }),
  birthDate: z.iso
    .date({ error: "Enter their date of birth" })
    .refine((birthDate) => birthDate <= formatCalendarDate(new Date()), {
      error: "Enter a date of birth that is not in the future",
    }),
}) satisfies z.ZodType<FamilyCareRequest>;

type FamilyCareRequestField = keyof z.infer<typeof familyCareRequestSchema>;

const FAMILY_CARE_REQUEST_FIELDS = Object.keys(
  familyCareRequestSchema.shape,
) as FamilyCareRequestField[];

const createInputReferences = () => ({
  relationship: createRef<HTMLInputElement>(),
  firstName: createRef<HTMLInputElement>(),
  lastName: createRef<HTMLInputElement>(),
  birthDate: createRef<HTMLInputElement>(),
});

const useFamilyCareRequestForm = (onSent: () => void) => {
  const { sendRequest } = useFamilyCareContext();
  const [inputReferences] = useState(createInputReferences);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const form = useForm({
    resolver: zodResolver(familyCareRequestSchema),
    defaultValues: { firstName: "", lastName: "", birthDate: "" },
  });

  const focusFirstError = (errors: FieldErrors<FamilyCareRequest>) => {
    const firstErrorField = FAMILY_CARE_REQUEST_FIELDS.find(
      (field) => errors[field],
    );
    if (firstErrorField) {
      inputReferences[firstErrorField].current?.focus();
    }
  };

  const submitRequest = form.handleSubmit(async (request) => {
    setIsSendingRequest(true);
    try {
      await sendRequest(request);
      form.reset();
      onSent();
    } catch (error) {
      form.setError("root.request", {
        message: (error as AsynchronousOperationError).message,
      });
    } finally {
      setIsSendingRequest(false);
    }
  }, focusFirstError);

  return {
    control: form.control,
    inputReferences,
    isSendingRequest,
    requestError: form.formState.errors.root?.request?.message,
    resetRequest: () => form.reset(),
    submitRequest,
  };
};

export type FamilyCareRequestInputReferences = ReturnType<
  typeof createInputReferences
>;

export type FamilyCareRequestControl = ReturnType<
  typeof useFamilyCareRequestForm
>["control"];

export default useFamilyCareRequestForm;
