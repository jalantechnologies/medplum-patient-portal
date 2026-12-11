import { z } from "zod";

import type { DemoPatient } from "../types";

const treatBlankAsUnset = (value: unknown) =>
  value === "" ? undefined : value;

const demoPatientSchema = z.object({
  name: z.string().min(1),
  journey: z.string().min(1),
  record: z.string().min(1),
  sources: z.array(z.string().min(1)).min(1),
  email: z.email(),
  password: z.string().min(1),
}) satisfies z.ZodType<DemoPatient>;

const demoPatientListSchema = z
  .string()
  .transform((value, context) => {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      context.addIssue({
        code: "custom",
        message: "Must be a JSON list of demo patients",
      });
      return z.NEVER;
    }
  })
  .pipe(z.array(demoPatientSchema).min(1));

const configurationSchema = z.object({
  VITE_MEDPLUM_SERVER_ADDRESS: z.url(),
  VITE_MEDPLUM_PROJECT_IDENTIFIER: z.string().min(1),
  VITE_SIGN_UP_ENABLED: z.preprocess(
    treatBlankAsUnset,
    z.stringbool().optional(),
  ),
  VITE_DEMO_PATIENTS: z.preprocess(
    treatBlankAsUnset,
    demoPatientListSchema.optional(),
  ),
});

export const readConfiguration = (environment: unknown) => {
  const parsedEnvironment = configurationSchema.safeParse(environment);
  if (!parsedEnvironment.success) {
    throw new Error(
      `The configuration is incomplete. Copy .env.example to .env.local and fill it in.\n${z.prettifyError(parsedEnvironment.error)}`,
    );
  }
  return {
    medplumServerAddress: parsedEnvironment.data.VITE_MEDPLUM_SERVER_ADDRESS,
    medplumProjectIdentifier:
      parsedEnvironment.data.VITE_MEDPLUM_PROJECT_IDENTIFIER,
    isSignUpEnabled: parsedEnvironment.data.VITE_SIGN_UP_ENABLED ?? false,
    demoPatients: parsedEnvironment.data.VITE_DEMO_PATIENTS ?? [],
  };
};

export const configuration = readConfiguration(import.meta.env);
