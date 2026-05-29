import { z } from "zod";

/**
 * Format a field path for user-friendly display
 */
function formatFieldPath(path: (string | number)[]): string {
  if (path.length === 0) return "root";

  return path.reduce((acc: string, segment, index) => {
    if (typeof segment === "number") {
      return `${acc}[${segment}]`;
    }
    return index === 0 ? String(segment) : `${acc}.${String(segment)}`;
  }, "");
}

/**
 * Generate a user-friendly error message with field context
 */
function generateFieldErrorMessage(error: z.ZodIssue): string {
  const fieldPath = formatFieldPath(error.path);
  const fieldName = fieldPath === "root" ? "value" : fieldPath;

  switch (error.code) {
    case "invalid_type":
      if (error.received === "undefined") {
        return `Field '${fieldName}' is required`;
      }
      return `Field '${fieldName}' must be ${error.expected}, received ${error.received}`;

    case "too_small":
      if (error.type === "string") {
        if (error.minimum === 1) {
          return `Field '${fieldName}' is required`;
        }
        return `Field '${fieldName}' must be at least ${error.minimum} characters long`;
      }
      if (error.type === "number") {
        return `Field '${fieldName}' must be at least ${error.minimum}`;
      }
      if (error.type === "array") {
        return `Field '${fieldName}' must contain at least ${error.minimum} items`;
      }
      return `Field '${fieldName}' is too small`;

    case "too_big":
      if (error.type === "string") {
        return `Field '${fieldName}' must be at most ${error.maximum} characters long`;
      }
      if (error.type === "number") {
        return `Field '${fieldName}' must be at most ${error.maximum}`;
      }
      if (error.type === "array") {
        return `Field '${fieldName}' must contain at most ${error.maximum} items`;
      }
      return `Field '${fieldName}' is too big`;

    case "invalid_string":
      if (error.validation === "email") {
        return `Field '${fieldName}' must be a valid email address`;
      }
      if (error.validation === "url") {
        return `Field '${fieldName}' must be a valid URL`;
      }
      if (error.validation === "regex") {
        return `Field '${fieldName}' format is invalid`;
      }
      return `Field '${fieldName}' is invalid`;

    case "custom":
      return error.message.includes(fieldName) ? error.message : `Field '${fieldName}': ${error.message}`;

    default:
      // For other error types, include field context if not already present
      return error.message.includes(fieldName) ? error.message : `Field '${fieldName}': ${error.message}`;
  }
}

/**
 * Create a validation function that uses Zod but returns enhanced error information.
 */
export function createValidator<T>(zodSchema: z.ZodSchema<T>) {
  return {
    validate: (value: unknown) => {
      const result = zodSchema.safeParse(value);
      if (result.success) {
        return { value: result.data, error: null };
      }

      // Convert Zod errors to enhanced format with field context
      const details = result.error.errors.map((err) => ({
        message: generateFieldErrorMessage(err),
        path: err.path,
        type: err.code,
        field: formatFieldPath(err.path),
      }));

      const error = {
        details,
        // Create a structured field map for easy access
        fields: details.reduce(
          (acc, detail) => {
            acc[detail.field] = detail.message;
            return acc;
          },
          {} as Record<string, string>,
        ),
        count: details.length,
      };

      return { value: null, error };
    },
  };
}

/**
 * Create a partial validation function for updates that makes all fields optional
 * but still applies defaults where appropriate.
 */
export function createPartialValidator<T extends Record<string, any>>(zodSchema: z.ZodObject<any>) {
  return {
    validate: (value: unknown) => {
      // For partial validation, we make the schema partial but still apply defaults
      const partialSchema = zodSchema.partial();
      const result = partialSchema.safeParse(value);

      if (result.success) {
        return { value: result.data, error: null };
      }

      // Convert Zod errors to enhanced format with field context
      const details = result.error.errors.map((err) => ({
        message: generateFieldErrorMessage(err),
        path: err.path,
        type: err.code,
        field: formatFieldPath(err.path),
      }));

      const error = {
        details,
        // Create a structured field map for easy access
        fields: details.reduce(
          (acc, detail) => {
            acc[detail.field] = detail.message;
            return acc;
          },
          {} as Record<string, string>,
        ),
        count: details.length,
      };

      return { value: null, error };
    },
  };
}
