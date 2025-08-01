import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";

import type { FastifySchemaValidationError } from "fastify/types/schema";
import { log } from "../logger";
import {
	ErrorAuthErrorResponse,
	ErrorGeneral,
	ErrorInvalidField,
	ErrorInvalidJsonInput,
	ErrorRequiredField,
	Errorx,
	MultiErrorx,
} from "@commercetools/connect-payments-sdk";
import type {
	TAuthErrorResponse,
	TErrorObject,
	TErrorResponse,
} from "./dtos/error.dto";
import type { ErrorResponseDTO } from "../../dtos/cybersource/cybersource-payment.dto";

// Cybersource-specific error classification constants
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

export interface ErrorClassification {
	statusCode: number;
	error: string;
	message: string;
	isClientError: boolean;
}

/**
 * Extracts missing or invalid field names from error messages and error objects
 */
function extractMissingFields(error: Error): string[] {
	const fields: string[] = [];

	try {
		// First, try to parse the error as a Cybersource error with structured details
		if (error.name === "CybersourceError" && "details" in error) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const errorDetails = (error as any).details;
			if (errorDetails && Array.isArray(errorDetails.details)) {
				for (const detail of errorDetails.details) {
					if (detail.field) {
						const fieldName = detail.field;
						const displayName =
							FIELD_DISPLAY_NAMES[fieldName] ||
							fieldName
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

		// If no fields found from structured error, try to parse JSON-like field references in message
		if (fields.length === 0) {
			const errorMessage = error.message;
			if (errorMessage.includes('"field":')) {
				const fieldMatches = errorMessage.match(/"field":\s*"([^"]+)"/g);
				if (fieldMatches) {
					for (const match of fieldMatches) {
						const fieldMatch = match.match(/"field":\s*"([^"]+)"/);
						if (fieldMatch?.[1]) {
							const fullFieldName = fieldMatch[1];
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
		}

		// Enhanced fallback: check against the complete required fields list
		if (fields.length === 0) {
			const errorLower = error.message.toLowerCase();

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

	// Special handling for CybersourceError
	if (error.name === "CybersourceError" && "details" in error) {
		const cybersourceError = error as any;
		const details = cybersourceError.details;

		// Check if this is a specific Cybersource API error
		if (details?.reason === "TRANSACTION_ALREADY_REVERSED_OR_SETTLED") {
			return {
				statusCode: 400,
				error: "Transaction Already Processed",
				message:
					details.message ||
					"The transaction has already been settled or reversed.",
				isClientError: true,
			};
		}

		// For other Cybersource errors, use the statusCode and message from the error
		if (cybersourceError.statusCode && details?.message) {
			return {
				statusCode: cybersourceError.statusCode,
				error: details.status || "Payment Processing Error",
				message: details.message,
				isClientError:
					cybersourceError.statusCode >= 400 &&
					cybersourceError.statusCode < 500,
			};
		}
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
		errorMessage.includes("invalid data") ||
		errorMessage.includes("invalid_data") ||
		errorName.includes("validation") ||
		(errorName.includes("cybersource") &&
			(errorMessage.includes("missing") ||
				errorMessage.includes("invalid_request") ||
				errorMessage.includes("invalid_data") ||
				errorMessage.includes("declined")))
	) {
		// For field validation errors, extract missing fields and provide specific details
		const isFieldError =
			errorMessage.includes("missing one or more fields") ||
			errorMessage.includes("missing_field") ||
			errorMessage.includes("required for field") ||
			errorMessage.includes("invalid data") ||
			errorMessage.includes("invalid_data");

		if (isFieldError) {
			// Extract missing fields from the error message and details
			const missingFields = extractMissingFields(error);
			const fieldsList =
				missingFields.length > 0 ? missingFields.join(", ") : "required fields";

			// Determine if it's missing or invalid data
			const isInvalidData =
				errorMessage.includes("invalid data") ||
				errorMessage.includes("invalid_data");
			const errorType = isInvalidData ? "invalid" : "missing";
			const actionText = isInvalidData
				? "Please correct the invalid information"
				: "Please provide all required billing information";

			return {
				statusCode: 400,
				error: "Payment Validation Error",
				message: `${isInvalidData ? "Invalid" : "Missing required"} fields: ${fieldsList}. ${actionText}.`,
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
			message:
				"Your session has expired. Please refresh the page and try again.",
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
			message:
				"The resource was modified by another process. Please try again.",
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
			message:
				"An error occurred while processing your payment. Please try again.",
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

function isFastifyValidationError(error: Error): error is FastifyError {
	return (error as unknown as FastifyError).validation !== undefined;
}

/**
 * Check if error should be handled as Cybersource payment error
 */
function isCybersourcePaymentError(error: Error): boolean {
	const errorMessage = error.message.toLowerCase();
	const errorName = error.name?.toLowerCase() || "";

	return (
		errorName === "cybersourceerror" ||
		errorName === "transactionalreadyreversedorsettled" ||
		errorMessage.includes("cybersource") ||
		errorMessage.includes("payment") ||
		errorMessage.includes("validation failed") ||
		errorMessage.includes("missing one or more fields") ||
		errorMessage.includes("invalid data") ||
		errorMessage.includes("invalid_data") ||
		errorMessage.includes("declined") ||
		errorMessage.includes("cart") ||
		errorMessage.includes("session") ||
		errorName.includes("cybersource") ||
		errorName.includes("payment") ||
		errorName.includes("validation") ||
		errorName.includes("session") ||
		errorName.includes("cart")
	);
}

export const errorHandler = (
	error: Error,
	req: FastifyRequest,
	reply: FastifyReply,
) => {
	// Handle Cybersource payment-specific errors
	if (isCybersourcePaymentError(error)) {
		return handleCybersourceError(error, reply);
	}

	if (isFastifyValidationError(error) && error.validation) {
		return handleErrors(
			transformValidationErrors(error.validation, req),
			reply,
		);
	}
	if (error instanceof ErrorAuthErrorResponse) {
		return handleAuthError(error, reply);
	}

	if (error instanceof Errorx) {
		return handleErrors([error], reply);
	}

	if (error instanceof MultiErrorx) {
		return handleErrors(error.errors, reply);
	}

	// If it isn't any of the cases above (for example a normal Error is thrown) then fallback to a general 500 internal server error
	return handleErrors(
		[
			new ErrorGeneral("Internal server error.", {
				cause: error,
				skipLog: false,
			}),
		],
		reply,
	);
};

const handleCybersourceError = (error: Error, reply: FastifyReply) => {
	const classification = classifyError(error);

	if (classification.isClientError) {
		log.warn(`Client error: ${classification.error}`, {
			error: error.message,
			errorName: error.name,
			statusCode: classification.statusCode,
		});
	} else {
		log.error(`Server error: ${classification.error}`, {
			error: error.message,
			errorName: error.name,
			stack: error.stack,
			statusCode: classification.statusCode,
		});
	}

	const errorResponse: ErrorResponseDTO = {
		error: classification.error,
		message: classification.message,
	};

	return reply.status(classification.statusCode).send(errorResponse);
};

const handleAuthError = (
	error: ErrorAuthErrorResponse,
	reply: FastifyReply,
) => {
	const transformedErrors: TErrorObject[] = transformErrorxToHTTPModel([error]);

	const response: TAuthErrorResponse = {
		message: error.message,
		statusCode: error.httpErrorStatus,
		errors: transformedErrors,
		error: transformedErrors[0].code,
		error_description: transformedErrors[0].message,
	};

	return reply.code(error.httpErrorStatus).send(response);
};

const handleErrors = (errorxList: Errorx[], reply: FastifyReply) => {
	const transformedErrors: TErrorObject[] =
		transformErrorxToHTTPModel(errorxList);

	const errorResponse: ErrorResponseDTO = {
		error: errorxList[0].code || "ValidationError",
		message: errorxList[0].message,
		errors: transformedErrors,
	};

	return reply.code(errorxList[0].httpErrorStatus).send(errorResponse);
};

const transformErrorxToHTTPModel = (errors: Errorx[]): TErrorObject[] => {
	const errorObjectList: TErrorObject[] = [];

	for (const err of errors) {
		if (err.skipLog) {
			log.debug(err.message, err);
		} else {
			log.error(err.message, err);
		}

		const tErrObj: TErrorObject = {
			code: err.code,
			message: err.message,
			...(err.fields ? err.fields : {}), // Add any additional field to the response object (which will differ per type of error)
		};

		errorObjectList.push(tErrObj);
	}

	return errorObjectList;
};

const transformValidationErrors = (
	errors: FastifySchemaValidationError[],
	req: FastifyRequest,
): Errorx[] => {
	const errorxList: Errorx[] = [];

	for (const err of errors) {
		switch (err.keyword) {
			case "required":
				// Custom message for missing reason in cancelPayment
				if (
					err.params.missingProperty === "reason" &&
					err.instancePath.includes("actions")
				) {
					// Check if this is a cancelPayment action
					const body = req.body as any;
					if (body?.actions?.[0]?.action === "cancelPayment") {
						const customError = new ErrorRequiredField("reason");
						customError.message = "Reason for cancellation is required";
						errorxList.push(customError);
					} else {
						errorxList.push(
							new ErrorRequiredField(err.params.missingProperty as string),
						);
					}
				} else {
					errorxList.push(
						new ErrorRequiredField(err.params.missingProperty as string),
					);
				}
				break;
			case "enum":
				errorxList.push(
					new ErrorInvalidField(
						getKeys(err.instancePath).join("."),
						getPropertyFromPath(err.instancePath, req.body),
						err.params.allowedValues as string,
					),
				);
				break;
		}
	}

	// If we cannot map the validation error to a CoCo error then return a general InvalidJsonError
	if (errorxList.length === 0) {
		errorxList.push(new ErrorInvalidJsonInput());
	}

	return errorxList;
};

const getKeys = (path: string) => path.replace(/^\//, "").split("/");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getPropertyFromPath = (path: string, obj: any): any => {
	const keys = getKeys(path);
	let value = obj;
	for (const key of keys) {
		value = value[key];
	}
	return value;
};
