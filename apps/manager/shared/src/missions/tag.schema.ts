import { z } from "zod";
import { mixedCaseIdSchema, optionalNameSchema, optionalDescriptionSchema } from "../common/validation.schema.js";

export const TagSchema = z.object({
  id: mixedCaseIdSchema,
  name: optionalNameSchema,
  description: optionalDescriptionSchema,
  values: z
    .array(
      z.string({
        required_error: "Tag value is required",
        invalid_type_error: "Tag value must be a string",
      }),
      {
        required_error: "Tag values list is required",
        invalid_type_error: "Tag values must be an array",
      },
    )
    .default([]),
});

export type Tag = z.infer<typeof TagSchema>;
