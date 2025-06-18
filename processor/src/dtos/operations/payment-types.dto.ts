import type { Payment } from "@commercetools/connect-payments-sdk";

/**
 * Extended payment method info to include card details
 */
export interface ExtendedPaymentMethodInfo {
	card?: {
		number?: string;
		expirationMonth?: string;
		expirationYear?: string;
		securityCode?: string;
		type?: string;
	};
}

/**
 * Type definition for Cybersource payment status
 */
export type CybersourcePaymentStatus =
	| "AUTHORIZED"
	| "AUTHORIZED_PENDING_REVIEW"
	| "AUTHORIZED_RISK_DECLINED"
	| "DECLINED"
	| "INVALID_REQUEST"
	| "PENDING_AUTHENTICATION"
	| "PENDING_REVIEW"
	| "AUTHORIZED_PENDING_SETTLEMENT";
