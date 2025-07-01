import type { FastifyReply } from "fastify";
import type { ErrorResponseDTO } from "../dtos/cybersource/cybersource-payment.dto";
import { appLogger } from "../payment-sdk";

export interface ErrorClassification {
      statusCode: number;
      error: string;
      message: string;
      isClientError: boolean;
}

const CYBERSOURCE_REQUIRED_FIELDS = [
      // Amount details
      "orderInformation.amountDetails.currency",
      "orderInformation.amountDetails.totalAmount",

      // Bill To information
      "orderInformation.billTo.address1",
      "orderInformation.billTo.administrativeArea",
      "orderInformation.billTo.country",
      "orderInformation.billTo.email",
      "orderInformation.billTo.firstName",
      "orderInformation.billTo.lastName",
      "orderInformation.billTo.locality",
      "orderInformation.billTo.postalCode",

      // Ship To information
      "orderInformation.shipTo.address1",
      "orderInformation.shipTo.administrativeArea",
      "orderInformation.shipTo.country",
      "orderInformation.shipTo.firstName",
      "orderInformation.shipTo.lastName",
      "orderInformation.shipTo.locality",
      "orderInformation.shipTo.postalCode",

      // Processing information
      "processingInformation.actionList",
      "processingInformation.actionTokenTypes",

      // Token information
      "tokenInformation.transientTokenJwt",
] as const;

/**
 * Maps field names to user-friendly display names
 */
const FIELD_DISPLAY_NAMES: Record<string, string> = {
      "orderInformation.amountDetails.currency": "currency",
      "orderInformation.amountDetails.totalAmount": "total amount",
      "orderInformation.billTo.address1": "billing address",
      "orderInformation.billTo.administrativeArea": "billing state/province",
      "orderInformation.billTo.country": "billing country",
      "orderInformation.billTo.email": "email address",
      "orderInformation.billTo.firstName": "first name",
      "orderInformation.billTo.lastName": "last name",
      "orderInformation.billTo.locality": "billing city",
      "orderInformation.billTo.postalCode": "billing postal code",
      "orderInformation.shipTo.address1": "shipping address",
      "orderInformation.shipTo.administrativeArea": "shipping state/province",
      "orderInformation.shipTo.country": "shipping country",
      "orderInformation.shipTo.firstName": "shipping first name",
      "orderInformation.shipTo.lastName": "shipping last name",
      "orderInformation.shipTo.locality": "shipping city",
      "orderInformation.shipTo.postalCode": "shipping postal code",
      "processingInformation.actionList": "processing action",
      "processingInformation.actionTokenTypes": "token type",
      "tokenInformation.transientTokenJwt": "payment token",
};

/**
 * Extracts missing field names from error messages
 */
function extractMissingFields(errorMessage: string): string[] {
      const fields: string[] = [];

      try {
            // Try to parse structured error data (JSON-like field references)
            if (errorMessage.includes('"field":')) {
                  const fieldMatches = errorMessage.match(/"field":\s*"([^"]+)"/g);
                  if (fieldMatches) {
                        for (const match of fieldMatches) {
                              const fieldMatch = match.match(/"field":\s*"([^"]+)"/);
                              if (fieldMatch?.[1]) {
                                    const fullFieldName = fieldMatch[1];
                                    // Use display name if available, otherwise clean up the field name
                                    const displayName =
                                          FIELD_DISPLAY_NAMES[fullFieldName] ||
                                          fullFieldName
                                                .replace(/^orderInformation\.billTo\./, "")
                                                .replace(/^orderInformation\.shipTo\./, "")
                                                .replace(/^orderInformation\.amountDetails\./, "")
                                                .replace(/^orderInformation\./, "")
                                                .replace(/^processingInformation\./, "")
                                                .replace(/^tokenInformation\./, "")
                                                .replace(/([A-Z])/g, " $1")
                                                .toLowerCase()
                                                .trim();

                                    if (displayName && !fields.includes(displayName)) {
                                          fields.push(displayName);
                                    }
                              }
                        }
                  }
            }

            // Enhanced fallback: check against the complete required fields list
            if (fields.length === 0) {
                  const errorLower = errorMessage.toLowerCase();

                  for (const requiredField of CYBERSOURCE_REQUIRED_FIELDS) {
                        const displayName = FIELD_DISPLAY_NAMES[requiredField];
                        const fieldParts = requiredField.split(".");
                        const shortFieldName = fieldParts[fieldParts.length - 1];

                        // Check if the error message mentions this field by any name
                        if (
                              errorLower.includes(requiredField.toLowerCase()) ||
                              errorLower.includes(shortFieldName.toLowerCase()) ||
                              (displayName && errorLower.includes(displayName.toLowerCase()))
                        ) {
                              if (displayName && !fields.includes(displayName)) {
                                    fields.push(displayName);
                              }
                        }
                  }
            }
      } catch (e) {
            // If parsing fails, return empty array and let the original message show
      }

      return fields;
}

/**
 * Classifies errors based on their characteristics and returns appropriate HTTP response details
 */
export function classifyError(error: unknown): ErrorClassification {
      if (!(error instanceof Error)) {
            return {
                  statusCode: 500,
                  error: "Internal Server Error",
                  message: "An unexpected error occurred",
                  isClientError: false,
            };
      }

      const errorMessage = error.message.toLowerCase();
      const errorName = error.name?.toLowerCase() || "";

      // Validation errors (400)
      if (
            errorMessage.includes("validation failed") ||
            errorMessage.includes("is required") ||
            errorMessage.includes("required for field") ||
            errorMessage.includes("missing one or more fields") ||
            errorMessage.includes("missing_field") ||
            errorMessage.includes("invalid_request") ||
            errorName.includes("validation") ||
            (errorName.includes("cybersource") &&
                  (errorMessage.includes("missing") ||
                        errorMessage.includes("invalid_request") ||
                        errorMessage.includes("declined")))
      ) {
            // For field validation errors, extract missing fields and provide specific details
            const isFieldError =
                  errorMessage.includes("missing one or more fields") ||
                  errorMessage.includes("missing_field") ||
                  errorMessage.includes("required for field");

            if (isFieldError) {
                  // Extract missing fields from the error message and details
                  const missingFields = extractMissingFields(error.message);
                  const fieldsList = missingFields.length > 0 ? missingFields.join(", ") : "required fields";

                  return {
                        statusCode: 400,
                        error: "Payment Validation Error",
                        message: `Missing required fields: ${fieldsList}. Please provide all required billing information.`,
                        isClientError: true,
                  };
            }

            return {
                  statusCode: 400,
                  error: "Bad Request",
                  message: error.message,
                  isClientError: true,
            };
      }

      // Cart/Payment state errors (400)
      if (
            errorMessage.includes("cart has already been paid") ||
            errorMessage.includes("payment amount") ||
            errorMessage.includes("cart not found") ||
            errorMessage.includes("payment not found") ||
            errorName.includes("cartpaid") ||
            errorName.includes("paymentamount")
      ) {
            return {
                  statusCode: 400,
                  error: "Payment Error",
                  message: error.message,
                  isClientError: true,
            };
      }

      // Cybersource-specific payment state errors (400)
      if (
            errorName.includes("transactionalreadyreversedorsettled") ||
            errorName.includes("transactionalreadysettled") ||
            errorName.includes("transactionalreadyrefunded") ||
            errorMessage.includes("transaction has already been settled or reversed") ||
            errorMessage.includes("transaction has already been settled") ||
            errorMessage.includes("transaction has already been refunded") ||
            errorMessage.includes("transaction_already_reversed_or_settled") ||
            errorMessage.includes("transaction_already_settled") ||
            errorMessage.includes("transaction_already_refunded")
      ) {
            return {
                  statusCode: 400,
                  error: "Transaction Already Processed",
                  message: error.message,
                  isClientError: true,
            };
      }

      // Authentication/Session errors (401)
      if (
            errorMessage.includes("session not active") ||
            errorMessage.includes("session expired") ||
            errorMessage.includes("unauthorized") ||
            errorMessage.includes("authentication") ||
            errorName.includes("session") ||
            errorName.includes("auth")
      ) {
            return {
                  statusCode: 401,
                  error: "Session Not Active",
                  message: "Your session has expired. Please refresh the page and try again.",
                  isClientError: true,
            };
      }

      // Resource not found errors (404)
      if (
            errorMessage.includes("not found") ||
            errorMessage.includes("does not exist") ||
            errorName.includes("notfound")
      ) {
            return {
                  statusCode: 404,
                  error: "Not Found",
                  message: error.message,
                  isClientError: true,
            };
      }

      // Conflict/Concurrency errors (409)
      if (
            errorMessage.includes("concurrent modification") ||
            errorMessage.includes("version mismatch") ||
            errorMessage.includes("conflict") ||
            errorName.includes("concurrent") ||
            errorName.includes("conflict")
      ) {
            return {
                  statusCode: 409,
                  error: "Conflict",
                  message: "The resource was modified by another process. Please try again.",
                  isClientError: true,
            };
      }

      if (
            (errorMessage.includes("cybersource") &&
                  (errorMessage.includes("connection") ||
                        errorMessage.includes("timeout") ||
                        errorMessage.includes("network"))) ||
            errorMessage.includes("payment processor") ||
            errorMessage.includes("external service") ||
            (errorName.includes("external") &&
                  !errorMessage.includes("missing") &&
                  !errorMessage.includes("invalid_request"))
      ) {
            return {
                  statusCode: 502,
                  error: "Payment Processing Error",
                  message: "An error occurred while processing your payment. Please try again.",
                  isClientError: false,
            };
      }

      // Default to internal server error (500)
      return {
            statusCode: 500,
            error: "Internal Server Error",
            message: "An unexpected error occurred while processing your request",
            isClientError: false,
      };
}

/**
 * Handles errors in a standardized way across all routes
 */
export function handleRouteError(error: unknown, reply: FastifyReply, context = "processing request"): FastifyReply {
      const classification = classifyError(error);

      // Log the error with appropriate level
      if (classification.isClientError) {
            appLogger.warn(
                  {
                        error: error instanceof Error ? error.message : "Unknown error",
                        errorName: error instanceof Error ? error.name : undefined,
                        context,
                        statusCode: classification.statusCode,
                  },
                  `Client error while ${context}`,
            );
      } else {
            appLogger.error(
                  {
                        error: error instanceof Error ? error.message : "Unknown error",
                        errorName: error instanceof Error ? error.name : undefined,
                        stack: error instanceof Error ? error.stack : undefined,
                        context,
                        statusCode: classification.statusCode,
                  },
                  `Server error while ${context}`,
            );
      }

      const errorResponse: ErrorResponseDTO = {
            error: classification.error,
            message: classification.message,
      };

      return reply.status(classification.statusCode).send(errorResponse);
}
