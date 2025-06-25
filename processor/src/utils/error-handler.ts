import type { FastifyReply } from "fastify";
import type { ErrorResponseDTO } from "../dtos/cybersource/cybersource-payment.dto";
import { appLogger } from "../payment-sdk";

export interface ErrorClassification {
	statusCode: number;
	error: string;
	message: string;
	isClientError: boolean;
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
		errorName.includes("validation")
	) {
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

	// External service errors (502)
	if (
		errorMessage.includes("cybersource") ||
		errorMessage.includes("payment processor") ||
		errorMessage.includes("external service") ||
		errorName.includes("cybersource") ||
		errorName.includes("external")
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

/**
 * Handles errors in a standardized way across all routes
 */
export function handleRouteError(
	error: unknown,
	reply: FastifyReply,
	context = "processing request",
): FastifyReply {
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
