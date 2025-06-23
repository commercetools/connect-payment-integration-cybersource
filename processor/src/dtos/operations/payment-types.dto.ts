import { Payment } from '@commercetools/connect-payments-sdk';
import { type PaymentMethodInfo } from '@commercetools/platform-sdk';

/**
 * Extended payment method info to include card details
 */
export interface ExtendedPaymentMethodInfo extends PaymentMethodInfo {
    card?: {
        number?: string;
        expirationMonth?: string;
        expirationYear?: string;
        securityCode?: string;
        type?: string;
    };
}

/**
 * Extended payment type to include custom fields
 */
export interface ExtendedPayment extends Payment {
    paymentMethodInfo: ExtendedPaymentMethodInfo;
    customFields?: {
        typeKey?: string;
        fields?: {
            firstName?: string;
            lastName?: string;
            address1?: string;
            locality?: string;
            administrativeArea?: string;
            postalCode?: string;
            country?: string;
            email?: string;
            phoneNumber?: string;
            [key: string]: unknown;
        };
    };
}

/**
 * Type definition for Cybersource payment status
 */
export type CybersourcePaymentStatus =
    | 'AUTHORIZED'
    | 'AUTHORIZED_PENDING_REVIEW'
    | 'AUTHORIZED_RISK_DECLINED'
    | 'DECLINED'
    | 'INVALID_REQUEST'
    | 'PENDING_AUTHENTICATION'
    | 'PENDING_REVIEW'
    | 'AUTHORIZED_PENDING_SETTLEMENT';
