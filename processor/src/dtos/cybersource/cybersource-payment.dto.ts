import { Static, Type } from '@sinclair/typebox';

/**
 * API Response Headers Schema
 */
export const ApiResponseHeadersSchema = Type.Record(Type.String(), Type.Array(Type.String()));

/**
 * Generic API Response Schema
 */
export const ApiResponseSchema = Type.Object({
  statusCode: Type.Number(),
  headers: ApiResponseHeadersSchema,
  message: Type.String(),
  data: Type.Optional(Type.Any()),
});

/**
 * Error Response Schema
 */
export const ErrorResponseSchema = Type.Object({
  error: Type.String(),
  message: Type.String(),
});

/**
 * Payment Resource Schema
 */
export const PaymentResourceSchema = Type.Object({
  name: Type.String(),
  id: Type.String(),
});

/**
 * Payment Options Schema
 */
export const PaymentOptionsSchema = Type.Object({
  resources: Type.Array(PaymentResourceSchema),
  type: Type.String(),
});

/**
 * Payment Method Schema
 */
export const PaymentMethodSchema = Type.Object({
  name: Type.String(),
});

/**
 * Payment Type Schema
 */
export const PaymentTypeSchema = Type.Object({
  method: PaymentMethodSchema,
  name: Type.String(),
});

/**
 * Payment Information Schema
 */
export const PaymentInformationSchema = Type.Object({
  paymentType: PaymentTypeSchema,
});

/**
 * Payment Response Schema
 */
export const PaymentResponseSchema = Type.Object({
  submitTimeUtc: Type.String(),
  paymentOptions: PaymentOptionsSchema,
  paymentInformation: PaymentInformationSchema,
  id: Type.String(),
  message: Type.String(),
  status: Type.String(),
});

// Type exports
export type ApiResponseHeadersDTO = Static<typeof ApiResponseHeadersSchema>;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export type ApiResponseDTO<T> = Static<typeof ApiResponseSchema>;
export type ErrorResponseDTO = Static<typeof ErrorResponseSchema>;
export type PaymentResourceDTO = Static<typeof PaymentResourceSchema>;
export type PaymentOptionsDTO = Static<typeof PaymentOptionsSchema>;
export type PaymentMethodDTO = Static<typeof PaymentMethodSchema>;
export type PaymentTypeDTO = Static<typeof PaymentTypeSchema>;
export type PaymentInformationDTO = Static<typeof PaymentInformationSchema>;
export type PaymentResponseDTO = Static<typeof PaymentResponseSchema>;

export interface CybersourcePaymentRequest {
  clientReferenceInformation: {
    code: string;
  };
  paymentInformation: {
    card: {
      number: string;
      expirationMonth: string;
      expirationYear: string;
      securityCode?: string;
    };
  };
  orderInformation: {
    amountDetails: {
      totalAmount: string;
      currency: string;
    };
    billTo: {
      firstName: string;
      lastName: string;
      address1: string;
      locality: string;
      administrativeArea: string;
      postalCode: string;
      country: string;
      email: string;
      phoneNumber: string;
    };
  };
}

export interface CybersourcePaymentResponse {
  id: string;
  status: string;
  clientReferenceInformation: {
    code: string;
  };
  orderInformation: {
    amountDetails: {
      totalAmount: string;
      currency: string;
    };
  };
  paymentInformation: {
    card: {
      number: string;
      expirationMonth: string;
      expirationYear: string;
    };
  };
  processingInformation: {
    status: string;
    reasonCode: string;
  };
}

export interface CybersourceCaptureContext {
  clientVersion: string;
  targetOrigins: string[];
  allowedCardNetworks: string[];
  allowedPaymentTypes: string[];
  country?: string;
  locale?: string;
  captureMandate?: {
    billingType?: string;
    requestEmail?: boolean;
    requestPhone?: boolean;
    requestShipping?: boolean;
    shipToCountries?: string[];
    showAcceptedNetworkIcons?: boolean;
  };
  orderInformation?: CybersourcePaymentResponse['orderInformation'];
}
