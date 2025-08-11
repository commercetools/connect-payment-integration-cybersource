import type {
	SessionHeaderAuthenticationHook,
	SessionQueryParamAuthenticationHook,
} from "@commercetools/connect-payments-sdk";
import type { Cart } from "@commercetools/platform-sdk";
import { type Static, Type } from "@sinclair/typebox";
import type CybersourcePaymentService from "../../services/cybersource-payment.service";

/**
 * API Response Headers Schema
 */
export const ApiResponseHeadersSchema = Type.Record(
	Type.String(),
	Type.Array(Type.String()),
);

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

export type ApiResponseDTO<_T> = Static<typeof ApiResponseSchema>;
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
	totalAmount: Type.Optional(Type.Number()),
	currency: Type.Optional(Type.String()),
	country: Type.Optional(Type.String()),
	paymentReference: Type.Optional(Type.String()),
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

export type CaptureContextAmountDetailsSchemaType = Static<
	typeof CaptureContextAmountDetailsSchema
>;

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
	transientTokenResponseOptions: Type.Optional(
		CaptureContextTransientTokenResponseOptionsSchema,
	),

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
	paymentReference: Type.Optional(Type.String()),
});

export const ProcessPaymentResponseSchema = Type.Object({
	payment: Type.Any(),
});

export type ProcessPaymentRequestDTO = Static<
	typeof ProcessPaymentRequestSchema
>;

export type CaptureContextRequestDTO = Static<
	typeof CaptureContextRequestSchema
>;

// Type representing a cart with validated billing information
export type CartWithValidBilling = Cart & {
	billingAddress: NonNullable<Cart["billingAddress"]> & {
		firstName: string;
		lastName: string;
		streetName: string;
		city: string;
		country: string;
		email: string;
	};
};

// Type representing a cart with validated shipping information
export type CartWithValidShipping = Cart & {
	shippingAddress: NonNullable<Cart["shippingAddress"]> & {
		firstName: string;
		lastName: string;
		streetName: string;
		city: string;
		country: string;
	};
};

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

export type CybersourcePaymentStatus = Static<
	typeof CybersourcePaymentStatusSchema
>;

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

export type CybersourceTransactionDTO = Static<
	typeof CybersourceTransactionSchema
>;

export type PaymentRoutesOptions = {
	paymentService: CybersourcePaymentService;
	sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
	sessionQueryParamAuthHook: SessionQueryParamAuthenticationHook;
};
