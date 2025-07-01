import { type Static, Type } from "@sinclair/typebox";
import CybersourcePaymentService from "../../services/cybersource-payment.service";
import type {
      SessionHeaderAuthenticationHook,
      SessionQueryParamAuthenticationHook,
} from "@commercetools/connect-payments-sdk";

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
      totalAmount: Type.Number(),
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

      completeMandate: Type.Optional(
            Type.Object({
                  type: Type.Union([Type.Literal("AUTH"), Type.Literal("CAPTURE")]),
                  decisionManager: Type.Boolean(),
            }),
      ),
});

export const ProcessPaymentRequestSchema = Type.Object({
      transientToken: Type.String(),
      captureContentToken: Type.String(),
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
      shipTo: Type.Optional(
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
            }),
      ),
});

export const ProcessPaymentResponseSchema = Type.Object({
      payment: Type.Any(),
});

export type ProcessPaymentRequestDTO = Static<typeof ProcessPaymentRequestSchema>;

export type CaptureContextRequestDTO = Static<typeof CaptureContextRequestSchema>;

export type CybersourceCaptureContext = CaptureContextRequestDTO;

export const CybersourcePaymentStatusSchema = Type.Union([
      Type.Literal("AUTHORIZED"),
      Type.Literal("PARTIAL_AUTHORIZED"),
      Type.Literal("AUTHORIZED_PENDING_REVIEW"),
      Type.Literal("DECLINED"),
      Type.Literal("AUTHORIZED_RISK_DECLINED"),
      Type.Literal("PENDING_AUTHENTICATION"),
      Type.Literal("INVALID_REQUEST"),
      Type.Literal("SERVER_ERROR"),
]);

export type CybersourcePaymentStatus = Static<typeof CybersourcePaymentStatusSchema>;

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

export const CybersourceTransactionSchema = Type.Object({
      id: Type.String(),
      rootId: Type.Optional(Type.String()),
      reconciliationId: Type.Optional(Type.String()),
      merchantId: Type.Optional(Type.String()),
      submitTimeUTC: Type.Optional(Type.String()),
      status: Type.Optional(CybersourcePaymentStatusSchema),
      applicationInformation: Type.Optional(Type.Any()),
      buyerInformation: Type.Optional(Type.Any()),
      clientReferenceInformation: Type.Optional(Type.Any()),
      consumerAuthenticationInformation: Type.Optional(Type.Any()),
      deviceInformation: Type.Optional(Type.Any()),
      errorInformation: Type.Optional(Type.Any()),
      installmentInformation: Type.Optional(Type.Any()),
      fraudMarkingInformation: Type.Optional(Type.Any()),
      healthCareInformation: Type.Optional(Type.Any()),
      merchantDefinedInformation: Type.Optional(Type.Array(Type.Any())),
      merchantInformation: Type.Optional(Type.Any()),
      orderInformation: Type.Optional(Type.Any()),
      paymentInformation: Type.Optional(Type.Any()),
      paymentInsightsInformation: Type.Optional(Type.Any()),
      payoutOptions: Type.Optional(Type.Any()),
      unscheduledPaymentInformation: Type.Optional(Type.Any()),
      processingInformation: Type.Optional(Type.Any()),
      processorInformation: Type.Optional(Type.Any()),
      recurringPaymentInformation: Type.Optional(Type.Any()),
      pointOfSaleInformation: Type.Optional(Type.Any()),
      riskInformation: Type.Optional(Type.Any()),
      senderInformation: Type.Optional(Type.Any()),
      tokenInformation: Type.Optional(Type.Any()),
      links: Type.Optional(Type.Any()),
});

export type CybersourceTransactionDTO = Static<typeof CybersourceTransactionSchema>;

export const TransactionApplicationInformationSchema = Type.Object({
      reasonCode: Type.Optional(Type.Number()),
      applications: Type.Optional(
            Type.Array(
                  Type.Object({
                        name: Type.String(),
                        reasonCode: Type.Optional(Type.String()),
                        rCode: Type.Optional(Type.String()),
                        rFlag: Type.Optional(Type.String()),
                        reconciliationId: Type.Optional(Type.String()),
                        rMessage: Type.Optional(Type.String()),
                        returnCode: Type.Optional(Type.Number()),
                  }),
            ),
      ),
});

export const TransactionErrorInformationSchema = Type.Object({
      message: Type.Optional(Type.String()),
});

export const MerchantDescriptorSchema = Type.Object({
      name: Type.Optional(Type.String()),
});

export const TransactionMerchantInformationSchema = Type.Object({
      merchantDescriptor: Type.Optional(MerchantDescriptorSchema),
});

export const TransactionAddressSchema = Type.Object({
      firstName: Type.Optional(Type.String()),
      lastName: Type.Optional(Type.String()),
      address1: Type.Optional(Type.String()),
      address2: Type.Optional(Type.String()),
      locality: Type.Optional(Type.String()),
      administrativeArea: Type.Optional(Type.String()),
      postalCode: Type.Optional(Type.String()),
      country: Type.Optional(Type.String()),
      phoneNumber: Type.Optional(Type.String()),
      email: Type.Optional(Type.String()),
});

export const TransactionAmountDetailsSchema = Type.Object({
      totalAmount: Type.Optional(Type.String()),
      currency: Type.Optional(Type.String()),
      taxAmount: Type.Optional(Type.String()),
      authorizedAmount: Type.Optional(Type.String()),
});

export const TransactionLineItemSchema = Type.Object({
      productCode: Type.Optional(Type.String()),
      taxAmount: Type.Optional(Type.Number()),
      quantity: Type.Optional(Type.Number()),
      unitPrice: Type.Optional(Type.Number()),
});

export const TransactionOrderInformationSchema = Type.Object({
      billTo: Type.Optional(TransactionAddressSchema),
      shipTo: Type.Optional(TransactionAddressSchema),
      amountDetails: Type.Optional(TransactionAmountDetailsSchema),
      shippingDetails: Type.Optional(Type.Object({})),
      invoiceDetails: Type.Optional(Type.Object({})),
      lineItems: Type.Optional(Type.Array(TransactionLineItemSchema)),
});

export const TransactionCardInfoSchema = Type.Object({
      suffix: Type.Optional(Type.String()),
      prefix: Type.Optional(Type.String()),
      expirationMonth: Type.Optional(Type.String()),
      expirationYear: Type.Optional(Type.String()),
      type: Type.Optional(Type.String()),
});

export const TransactionPaymentTypeSchema = Type.Object({
      name: Type.Optional(Type.String()),
      type: Type.Optional(Type.String()),
      method: Type.Optional(Type.String()),
});

export const TransactionFluidDataSchema = Type.Object({
      descriptor: Type.Optional(Type.String()),
});

export const TransactionIssuerInformationSchema = Type.Object({
      country: Type.Optional(Type.String()),
});

export const TransactionPaymentInformationSchema = Type.Object({
      customer: Type.Optional(Type.Object({})),
      paymentInstrument: Type.Optional(Type.Object({})),
      instrumentIdentifier: Type.Optional(Type.Object({})),
      shippingAddress: Type.Optional(Type.Object({})),
      paymentType: Type.Optional(TransactionPaymentTypeSchema),
      card: Type.Optional(TransactionCardInfoSchema),
      invoice: Type.Optional(Type.Object({})),
      accountFeatures: Type.Optional(Type.Object({})),
      fluidData: Type.Optional(TransactionFluidDataSchema),
      issuerInformation: Type.Optional(TransactionIssuerInformationSchema),
      paymentAccountInformation: Type.Optional(
            Type.Object({
                  card: Type.Optional(Type.Object({})),
                  features: Type.Optional(Type.Object({})),
                  network: Type.Optional(Type.Object({})),
            }),
      ),
});

export const TransactionProcessingInformationSchema = Type.Object({
      paymentSolution: Type.Optional(Type.String()),
      commerceIndicator: Type.Optional(Type.String()),
      commerceIndicatorLabel: Type.Optional(Type.String()),
      authorizationOptions: Type.Optional(
            Type.Object({
                  authType: Type.Optional(Type.String()),
                  initiator: Type.Optional(
                        Type.Object({
                              merchantInitiatedTransaction: Type.Optional(Type.Object({})),
                        }),
                  ),
                  cardVerificationIndicator: Type.Optional(Type.Boolean()),
            }),
      ),
      bankTransferOptions: Type.Optional(Type.Object({})),
      japanPaymentOptions: Type.Optional(Type.Object({})),
      fundingOptions: Type.Optional(
            Type.Object({
                  firstRecurringPayment: Type.Optional(Type.Boolean()),
            }),
      ),
      ecommerceIndicator: Type.Optional(Type.String()),
      reconciliationId: Type.Optional(Type.String()),
      captureOptions: Type.Optional(Type.Object({})),
});

export const TransactionProcessorInformationSchema = Type.Object({
      processor: Type.Optional(
            Type.Object({
                  name: Type.Optional(Type.String()),
            }),
      ),
      networkTransactionId: Type.Optional(Type.String()),
      approvalCode: Type.Optional(Type.String()),
      responseCode: Type.Optional(Type.String()),
      avs: Type.Optional(
            Type.Object({
                  code: Type.Optional(Type.String()),
                  codeRaw: Type.Optional(Type.String()),
            }),
      ),
      cardVerification: Type.Optional(Type.Object({})),
      achVerification: Type.Optional(
            Type.Object({
                  resultCodeRaw: Type.Optional(Type.String()),
            }),
      ),
      electronicVerificationResults: Type.Optional(Type.Object({})),
});

export const TransactionPointOfSaleInformationSchema = Type.Object({
      terminalId: Type.Optional(Type.String()),
});

export const TransactionRiskInformationSchema = Type.Object({
      profile: Type.Optional(
            Type.Object({
                  name: Type.Optional(Type.String()),
                  decision: Type.Optional(Type.String()),
            }),
      ),
      rules: Type.Optional(
            Type.Array(
                  Type.Object({
                        name: Type.Optional(Type.String()),
                        decision: Type.Optional(Type.String()),
                  }),
            ),
      ),
      score: Type.Optional(
            Type.Object({
                  factorCodes: Type.Optional(Type.Array(Type.String())),
                  result: Type.Optional(Type.Number()),
            }),
      ),
});

export const TransactionLinkSchema = Type.Object({
      href: Type.String(),
      method: Type.String(),
});

export const TransactionLinksSchema = Type.Object({
      self: Type.Optional(TransactionLinkSchema),
});

// Enhanced transaction schema that matches the detailed response
export const CybersourceTransactionResponseSchema = Type.Object({
      id: Type.String(),
      rootId: Type.Optional(Type.String()),
      reconciliationId: Type.Optional(Type.String()),
      submitTimeUTC: Type.Optional(Type.String()),
      merchantId: Type.Optional(Type.String()),
      applicationInformation: Type.Optional(TransactionApplicationInformationSchema),
      buyerInformation: Type.Optional(Type.Object({})),
      clientReferenceInformation: Type.Optional(
            Type.Object({
                  code: Type.Optional(Type.String()),
                  applicationName: Type.Optional(Type.String()),
                  applicationVersion: Type.Optional(Type.String()),
                  partner: Type.Optional(Type.Object({})),
            }),
      ),
      consumerAuthenticationInformation: Type.Optional(
            Type.Object({
                  eciRaw: Type.Optional(Type.String()),
                  strongAuthentication: Type.Optional(Type.Object({})),
            }),
      ),
      deviceInformation: Type.Optional(Type.Object({})),
      errorInformation: Type.Optional(TransactionErrorInformationSchema),
      installmentInformation: Type.Optional(Type.Object({})),
      fraudMarkingInformation: Type.Optional(Type.Object({})),
      merchantInformation: Type.Optional(TransactionMerchantInformationSchema),
      orderInformation: Type.Optional(TransactionOrderInformationSchema),
      paymentInformation: Type.Optional(TransactionPaymentInformationSchema),
      paymentInsightsInformation: Type.Optional(
            Type.Object({
                  responseInsights: Type.Optional(Type.Object({})),
                  ruleResults: Type.Optional(Type.Object({})),
            }),
      ),
      payoutInformation: Type.Optional(
            Type.Object({
                  pushFunds: Type.Optional(Type.Object({})),
                  pullFunds: Type.Optional(Type.Object({})),
            }),
      ),
      payoutOptions: Type.Optional(Type.Object({})),
      processingInformation: Type.Optional(TransactionProcessingInformationSchema),
      processorInformation: Type.Optional(TransactionProcessorInformationSchema),
      pointOfSaleInformation: Type.Optional(TransactionPointOfSaleInformationSchema),
      riskInformation: Type.Optional(TransactionRiskInformationSchema),
      recipientInformation: Type.Optional(Type.Object({})),
      senderInformation: Type.Optional(
            Type.Object({
                  paymentInformation: Type.Optional(
                        Type.Object({
                              customer: Type.Optional(Type.Object({})),
                              paymentType: Type.Optional(TransactionPaymentTypeSchema),
                              card: Type.Optional(TransactionCardInfoSchema),
                              invoice: Type.Optional(Type.Object({})),
                              accountFeatures: Type.Optional(Type.Object({})),
                              fluidData: Type.Optional(TransactionFluidDataSchema),
                              issuerInformation: Type.Optional(Type.Object({})),
                              paymentAccountInformation: Type.Optional(Type.Object({})),
                        }),
                  ),
            }),
      ),
      tokenInformation: Type.Optional(Type.Object({})),
      _links: Type.Optional(TransactionLinksSchema),
      recurringPaymentInformation: Type.Optional(Type.Object({})),
      unscheduledPaymentInformation: Type.Optional(Type.Object({})),
      status: Type.Optional(Type.String()),
      healthCareInformation: Type.Optional(Type.Any()),
      merchantDefinedInformation: Type.Optional(Type.Array(Type.Any())),
});

export type CybersourceTransactionResponseDTO = Static<typeof CybersourceTransactionResponseSchema>;

export type PaymentRoutesOptions = {
      paymentService: CybersourcePaymentService;
      sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
      sessionQueryParamAuthHook: SessionQueryParamAuthenticationHook;
};

export enum PaymentOutcome {
      AUTHORIZED = "Authorized",
      REJECTED = "Rejected",
}

export enum PaymentMethodType {
      CARD = "Card",
      INVOICE = "Invoice",
      PURCHASE_ORDER = "PurchaseOrder",
}
