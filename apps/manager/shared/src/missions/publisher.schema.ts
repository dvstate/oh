import { z } from "zod";
import { idSchema, requiredNameSchema, optionalDescriptionSchema } from "../common/validation.schema.js";
import { SensorSchema } from "./sensor.schema.js";

export const PublisherSchema = z.object({
  id: idSchema,
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  publicKey: z
    .string({
      invalid_type_error: "Public key must be a string",
    })
    .optional(),
  sensors: z
    .array(SensorSchema, {
      required_error: "Sensors list is required",
      invalid_type_error: "Sensors must be an array",
    })
    .default([]),
});

export type Publisher = z.infer<typeof PublisherSchema>;
