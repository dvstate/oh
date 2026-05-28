import { z } from "zod";

export const UserSettingsSchema = z.object({
  email: z
    .string({
      invalid_type_error: "Email must be a string",
    })
    .email({
      message: "Email must be a valid email address (e.g., user@example.com)",
    })
    .optional(),
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;
