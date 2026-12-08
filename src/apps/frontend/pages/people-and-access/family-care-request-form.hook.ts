import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { useFamilyCareContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  FamilyCareRequest,
  FamilyRelationship,
} from "../../types";
import formatCalendarDate from "./calendar-date";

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

const useFamilyCareRequestForm = (onSent: () => void) => {
  const { isSendingRequest, sendRequest } = useFamilyCareContext();
  const form = useForm({
    resolver: zodResolver(familyCareRequestSchema),
    defaultValues: { firstName: "", lastName: "", birthDate: "" },
  });

  const submitRequest = form.handleSubmit(async (request) => {
    try {
      await sendRequest(request);
      form.reset();
      onSent();
    } catch (error) {
      form.setError("root.request", {
        message: (error as AsynchronousOperationError).message,
      });
    }
  });

  return {
    control: form.control,
    isSendingRequest,
    requestError: form.formState.errors.root?.request?.message,
    resetRequest: () => form.reset(),
    submitRequest,
  };
};

export default useFamilyCareRequestForm;
