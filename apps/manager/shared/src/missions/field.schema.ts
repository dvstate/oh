import { z } from "zod";
import { fieldIdSchema, optionalNameSchema, optionalDescriptionSchema } from "../common/validation.schema.js";

export const FieldTypeSchema = z.enum(["STRING", "INT", "FLOAT", "BOOL"], {
  required_error: "Field type is required",
  invalid_type_error: "Field type must be one of: STRING, INT, FLOAT, BOOL",
});

export const FieldSchema = z.object({
  id: fieldIdSchema,
  name: optionalNameSchema,
  type: FieldTypeSchema,
  description: optionalDescriptionSchema,
});

export type Field = z.infer<typeof FieldSchema>;
export type FieldType = z.infer<typeof FieldTypeSchema>;
