import {
	Errorx,
	type ErrorxAdditionalOpts,
	ErrorInvalidOperation,
	ErrorRequiredField,
} from "@commercetools/connect-payments-sdk";

export type CybersourceApiErrorData = {
	status: number;
	errorCode?: string;
	message: string;
	reason?: string;
	details?: Array<{
		field: string;
		reason: string;
	}>;
};

export class CybersourceApiError extends Errorx {
	constructor(
		errorData: CybersourceApiErrorData,
		additionalOpts?: ErrorxAdditionalOpts,
	) {
		super({
			code: `CybersourceError-${errorData.errorCode || errorData.reason || "Unknown"}`,
			httpErrorStatus: errorData.status,
			message: errorData.message,
			...additionalOpts,
		});
	}
}

export class CybersourceValidationError extends ErrorRequiredField {
	constructor(
		field: string,
		message?: string,
		additionalOpts?: ErrorxAdditionalOpts,
	) {
		super(field, additionalOpts);
		if (message) {
			this.message = message;
		}
	}
}

export class CybersourceTransactionError extends ErrorInvalidOperation {
	constructor(
		message: string,
		reason?: string,
		additionalOpts?: ErrorxAdditionalOpts,
	) {
		const { fields, ...rest } = additionalOpts || {};
		super(message, {
			fields: {
				...fields,
				reason,
			},
			...rest,
		});
	}
}

export class CybersourceSessionError extends ErrorInvalidOperation {}

export type CybersourceClientErrorData = {
	status?: string;
	reason?: string;
	message?: string;
	details?: Array<{
		field: string;
		reason: string;
	}>;
};

/**
 * Maps CyberSource error responses to appropriate error classes
 */
export function createCybersourceError(
	errorData: CybersourceClientErrorData,
	statusCode: number = 400,
): Errorx {
	const reason = errorData.reason?.toUpperCase() || "";
	const message =
		errorData.message || "An error occurred while processing your payment";

	// Handle specific transaction state errors
	if (
		reason === "TRANSACTION_ALREADY_REVERSED_OR_SETTLED" ||
		reason === "TRANSACTION_ALREADY_SETTLED" ||
		reason === "TRANSACTION_ALREADY_REFUNDED"
	) {
		return new CybersourceTransactionError(message, reason, { skipLog: true });
	}

	// Handle validation errors with field details
	if (errorData.details && errorData.details.length > 0) {
		const firstDetail = errorData.details[0];
		return new CybersourceValidationError(
			firstDetail.field,
			`${firstDetail.field}: ${firstDetail.reason}`,
			{
				fields: {
					details: errorData.details,
				},
			},
		);
	}

	// Handle missing field errors
	if (reason === "MISSING_FIELD" || reason === "INVALID_DATA") {
		return new CybersourceValidationError("required_fields", message, {
			fields: {
				reason,
			},
		});
	}

	// Default to API error
	return new CybersourceApiError({
		status: statusCode,
		errorCode: errorData.status,
		message,
		reason,
		details: errorData.details,
	});
}
