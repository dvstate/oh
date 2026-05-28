import Joi from "joi";

/**
 * Standardized ID schema for all object IDs across the application
 * Requirements:
 * - Can only contain lowercase letters, numbers, hyphens, and underscores
 * - Required property
 * - Minimum length: 1 character
 * - Maximum length: 100 characters
 */
export const idSchema = Joi.string()
  .pattern(/^[a-z0-9_-]+$/)
  .min(1)
  .max(100)
  .required()
  .messages({
    "string.pattern.base": "ID can only contain lowercase letters, numbers, underscores, and hyphens",
    "string.min": "ID must be at least 1 character long",
    "string.max": "ID must be at most 100 characters long",
  });

/**
 * Optional ID schema for update operations where ID might not be required
 */
export const optionalIdSchema = Joi.string()
  .pattern(/^[a-z0-9_-]+$/)
  .min(1)
  .max(100)
  .optional()
  .messages({
    "string.pattern.base": "ID can only contain lowercase letters, numbers, underscores, and hyphens",
    "string.min": "ID must be at least 1 character long",
    "string.max": "ID must be at most 100 characters long",
  });

/**
 * Mixed-case ID schema for legacy compatibility or special cases
 * that need to support uppercase letters
 */
export const mixedCaseIdSchema = Joi.string()
  .pattern(/^[a-zA-Z0-9_-]+$/)
  .min(1)
  .max(100)
  .required()
  .messages({
    "string.pattern.base": "ID can only contain alphanumeric characters, underscores, and hyphens",
    "string.min": "ID must be at least 1 character long",
    "string.max": "ID must be at most 100 characters long",
  });

/**
 * Optional description schema for fields that accept descriptions (up to 500 characters)
 */
export const optionalDescriptionSchema = Joi.string().max(500).optional().messages({
  "string.max": "Description must be less than 500 characters",
});

/**
 * Required description schema for fields that require descriptions (1-500 characters)
 */
export const requiredDescriptionSchema = Joi.string().max(500).required().messages({
  "string.min": "Description must be at least 1 character long",
  "string.max": "Description must be less than 500 characters",
});

/**
 * Required name schema for fields that require short names (1-100 characters)
 */
export const requiredNameSchema = Joi.string().min(1).max(100).optional().messages({
  "string.min": "Name must be at least 1 character long",
  "string.max": "Name must be less than 100 characters",
});

/**
 * Optional name schema for fields that require short names (1-100 characters)
 */
export const optionalNameSchema = Joi.string().max(100).optional().messages({
  "string.max": "Name must be less than 100 characters",
});
