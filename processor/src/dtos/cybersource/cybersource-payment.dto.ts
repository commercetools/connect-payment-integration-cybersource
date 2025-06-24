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
  errors: Type.Optional(
    Type.Array(
      Type.Object({
        code: Type.String(),
        message: Type.String(),
        field: Type.Optional(Type.String()),
      }),
    ),
  ),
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
  paymentOptions: Type.Array(Type.String()),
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

export type PaymentResponseDTO = Static<typeof PaymentResponseSchema>;

export const CaptureContextBillToSchema = Type.Object({
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  address3: Type.Optional(Type.String()),
  address4: Type.Optional(Type.String()),
  administrativeArea: Type.Optional(Type.String()),
  buildingNumber: Type.Optional(Type.String()),
  country: Type.Optional(Type.String()),
  district: Type.Optional(Type.String()),
  locality: Type.Optional(Type.String()),
  postalCode: Type.Optional(Type.String()),
});

export const CapturePaymentRequestSchema = Type.Object({
  transient_token: Type.String(),
});

export type CapturePaymentRequestDTO = Static<typeof CapturePaymentRequestSchema>;

export const CaptureContextCompanySchema = Type.Object({
  name: Type.Optional(Type.String()),
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  address3: Type.Optional(Type.String()),
  address4: Type.Optional(Type.String()),
  administrativeArea: Type.Optional(Type.String()),
  buildingNumber: Type.Optional(Type.String()),
  country: Type.Optional(Type.String()),
  district: Type.Optional(Type.String()),
  locality: Type.Optional(Type.String()),
  postalCode: Type.Optional(Type.String()),
  email: Type.Optional(Type.String()),
  firstName: Type.Optional(Type.String()),
  lastName: Type.Optional(Type.String()),
  middleName: Type.Optional(Type.String()),
  nameSuffix: Type.Optional(Type.String()),
  title: Type.Optional(Type.String()),
  phoneNumber: Type.Optional(Type.String()),
  phoneType: Type.Optional(Type.String()),
});

export const CaptureContextShipToSchema = Type.Object({
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  address3: Type.Optional(Type.String()),
  address4: Type.Optional(Type.String()),
  administrativeArea: Type.Optional(Type.String()),
  buildingNumber: Type.Optional(Type.String()),
  country: Type.Optional(Type.String()),
  district: Type.Optional(Type.String()),
  locality: Type.Optional(Type.String()),
  postalCode: Type.Optional(Type.String()),
  firstName: Type.Optional(Type.String()),
  lastName: Type.Optional(Type.String()),
});

export const CaptureContextAmountDetailsSchema = Type.Object({
  totalAmount: Type.String(),
  currency: Type.String(),
  country: Type.Optional(Type.String()),
  billTo: Type.Optional(
    Type.Object({
      firstName: Type.Optional(Type.String()),
      lastName: Type.Optional(Type.String()),
      address1: Type.Optional(Type.String()),
      address2: Type.Optional(Type.String()),
      address3: Type.Optional(Type.String()),
      locality: Type.Optional(Type.String()),
      administrativeArea: Type.Optional(Type.String()),
      postalCode: Type.Optional(Type.String()),
      country: Type.Optional(Type.String()),
      phoneNumber: Type.Optional(Type.String()),
      email: Type.Optional(Type.String()),
    }),
  ),
});

export type CaptureContextAmountDetailsSchemaType = Static<typeof CaptureContextAmountDetailsSchema>;

export const CaptureContextOrderInformationSchema = Type.Object({
  amountDetails: CaptureContextAmountDetailsSchema,
  billTo: Type.Optional(CaptureContextBillToSchema),
  company: Type.Optional(CaptureContextCompanySchema),
  shipTo: Type.Optional(CaptureContextShipToSchema),
});

export const CaptureContextCaptureMandateSchema = Type.Object({
  billingType: Type.String(),
  requestEmail: Type.Boolean(),
  requestPhone: Type.Boolean(),
  requestShipping: Type.Boolean(),
  shipToCountries: Type.Optional(Type.Array(Type.String())),
  showAcceptedNetworkIcons: Type.Boolean(),
  requestSaveCard: Type.Optional(Type.Boolean()),
  comboCard: Type.Optional(Type.Boolean()),
});

export const CaptureContextTransientTokenResponseOptionsSchema = Type.Object({
  includeCardPrefix: Type.Optional(Type.Boolean()),
});

export const CaptureContextRequestSchema = Type.Object({
  clientVersion: Type.String(),
  targetOrigins: Type.Array(Type.String()),
  allowedCardNetworks: Type.Array(Type.String()),
  allowedPaymentTypes: Type.Array(Type.String()),
  country: Type.String(),
  locale: Type.String(),
  captureMandate: CaptureContextCaptureMandateSchema,
  orderInformation: CaptureContextOrderInformationSchema,
  transientTokenResponseOptions: Type.Optional(CaptureContextTransientTokenResponseOptionsSchema),
});

export const ProcessPaymentRequestSchema = Type.Object({
  transientToken: Type.String(),
  billTo: Type.Optional(
    Type.Object({
      firstName: Type.Optional(Type.String()),
      lastName: Type.Optional(Type.String()),
      address1: Type.Optional(Type.String()),
      address2: Type.Optional(Type.String()),
      address3: Type.Optional(Type.String()),
      locality: Type.Optional(Type.String()),
      administrativeArea: Type.Optional(Type.String()),
      postalCode: Type.Optional(Type.String()),
      country: Type.Optional(Type.String()),
      phoneNumber: Type.Optional(Type.String()),
      email: Type.Optional(Type.String()),
    }),
  ),
});

export type ProcessPaymentRequestDTO = Static<typeof ProcessPaymentRequestSchema>;

export type CaptureContextRequestDTO = Static<typeof CaptureContextRequestSchema>;

export type CybersourceCaptureContext = CaptureContextRequestDTO;

export type CybersourcePaymentRequest = {
  clientReferenceInformation: {
    code: string;
  };
  paymentInformation: {
    card: {
      number: string;
      expirationMonth?: string;
      expirationYear?: string;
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
};

export type CybersourcePaymentResponse = {
  id: string;
  status: string;
  processingInformation?: {
    status?: string;
    reasonCode?: string;
  };
};

export enum PaymentOutcome {
  AUTHORIZED = 'Authorized',
  REJECTED = 'Rejected',
}

export enum PaymentMethodType {
  CARD = 'Card',
  INVOICE = 'Invoice',
  PURCHASE_ORDER = 'PurchaseOrder',

}