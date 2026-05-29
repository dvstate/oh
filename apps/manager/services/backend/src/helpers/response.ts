import { Response } from "express";
import { ApiResponse } from "../types/index.js";
import log from "../services/logger.js";

/**
 * Send a success response
 */
export function sendSuccess<T = any>(res: Response, data?: T, message = "Success", statusCode = 200): Response {
  const response: ApiResponse<T> = {
    success: true,
    message,
    data,
  };

  return res.status(statusCode).json(response);
}

/**
 * Send an error response
 */
export function sendError(res: Response, message = "An error occurred", statusCode = 500, error?: any): Response {
  const response: ApiResponse = {
    success: false,
    message,
    error: error?.message || error,
  };

  // Log error for debugging (in production, use proper logging)
  if (process.env.NODE_ENV !== "production" && error) {
    log.error("Error:", error);
  }

  return res.status(statusCode).json(response);
}

/**
 * Send a validation error response with enhanced field-specific information
 */
export function sendValidationError(res: Response, errors: string | string[] | Record<string, any>): Response {
  // Handle enhanced validation error structure from our validator
  if (errors && typeof errors === "object" && "fields" in errors && "count" in errors) {
    const enhancedError = errors as { fields: Record<string, string>; count: number; details: any[] };

    // Create a user-friendly summary message
    const fieldCount = enhancedError.count;
    const fieldNames = Object.keys(enhancedError.fields);

    let summaryMessage: string;
    if (fieldCount === 1) {
      summaryMessage = `Validation failed for field: ${fieldNames[0]}`;
    } else if (fieldCount <= 3) {
      summaryMessage = `Validation failed for fields: ${fieldNames.join(", ")}`;
    } else {
      summaryMessage = `Validation failed for ${fieldCount} fields`;
    }

    const response: ApiResponse = {
      success: false,
      message: summaryMessage,
      error: {
        type: "validation_error",
        fields: enhancedError.fields,
        count: enhancedError.count,
        details: enhancedError.details,
      },
    };

    return res.status(400).json(response);
  }

  // Handle legacy error formats
  const errorMessage =
    typeof errors === "string" ? errors : Array.isArray(errors) ? errors.join(", ") : "Validation failed";

  return sendError(res, errorMessage, 400, errors);
}

/**
 * Send an unauthorized response
 */
export function sendUnauthorized(res: Response, message = "Unauthorized"): Response {
  return sendError(res, message, 401);
}

/**
 * Send a forbidden response
 */
export function sendForbidden(res: Response, message = "Forbidden"): Response {
  return sendError(res, message, 403);
}

/**
 * Send a not found response
 */
export function sendNotFound(res: Response, resource = "Resource"): Response {
  return sendError(res, `${resource} not found`, 404);
}

/**
 * Send a created response
 */
export function sendCreated<T = any>(res: Response, data?: T, message = "Created successfully"): Response {
  return sendSuccess(res, data, message, 201);
}

/**
 * Send a no content response
 */
export function sendNoContent(res: Response): Response {
  return res.status(204).send();
}

/**
 * Send a paginated response
 */
export function sendPaginated<T = any>(
  res: Response,
  items: T[],
  page: number,
  pageSize: number,
  total: number,
  message = "Success",
): Response {
  const totalPages = Math.ceil(total / pageSize);

  const response = {
    success: true,
    message,
    data: {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrevious: page > 1,
      },
    },
  };

  return res.status(200).json(response);
}
