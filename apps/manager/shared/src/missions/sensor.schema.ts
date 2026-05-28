import { z } from "zod";
import { mixedCaseIdSchema, optionalNameSchema, optionalDescriptionSchema } from "../common/validation.schema.js";
import { FieldSchema } from "./field.schema.js";
import { TagSchema } from "./tag.schema.js";

export const SensorSchema = z.object({
  id: mixedCaseIdSchema,
  name: optionalNameSchema,
  description: optionalDescriptionSchema,
  fields: z
    .array(FieldSchema, {
      required_error: "Fields list is required",
      invalid_type_error: "Fields must be an array",
    })
    .default([]),
  tags: z
    .array(TagSchema, {
      required_error: "Tags list is required",
      invalid_type_error: "Tags must be an array",
    })
    .default([]),
});

export type Sensor = z.infer<typeof SensorSchema>;
