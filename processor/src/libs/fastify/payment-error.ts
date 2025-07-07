/**
 * Custom error class for payment-related errors.
 * This allows route handlers to provide context to the centralized error handler.
 */
export class PaymentError extends Error {
	public readonly context?: string;

	constructor(message: string, context?: string) {
		super(message);
		this.name = "PaymentError";
		this.context = context;
	}
}

export default PaymentError;
