import { Static, Type } from '@sinclair/typebox';

/**
 * API Response Headers Schema
 */
export const ApiResponseHeadersSchema = Type.Record(Type.String(), Type.Array(Type.String()));

/**
 * Generic API Response Schema
 */
export const ApiResponseSchema = Type.Object({
    /** The status code of HTTP response */
    statusCode: Type.Number(),
    /** The headers of HTTP response */
    headers: ApiResponseHeadersSchema,
    /** The message from the response */
    message: Type.String(),
    /** The object deserialized from response body */
    data: Type.Optional(Type.Any())
});

/**
 * Payment Resource Schema
 */
export const PaymentResourceSchema = Type.Object({
    /** The name of the payment resource */
    name: Type.String(),
    /** The unique identifier of the payment resource */
    id: Type.String()
});

/**
 * Payment Options Schema
 */
export const PaymentOptionsSchema = Type.Object({
    /** Array of available payment resources */
    resources: Type.Array(PaymentResourceSchema),
    /** The type of payment options */
    type: Type.String()
});

/**
 * Payment Method Schema
 */
export const PaymentMethodSchema = Type.Object({
    /** The name of the payment method */
    name: Type.String()
});

/**
 * Payment Type Schema
 */
export const PaymentTypeSchema = Type.Object({
    /** The method details of the payment */
    method: PaymentMethodSchema,
    /** The name of the payment type */
    name: Type.String()
});

/**
 * Payment Information Schema
 */
export const PaymentInformationSchema = Type.Object({
    /** The payment type details */
    paymentType: PaymentTypeSchema
});

/**
 * Payment Response Schema
 */
export const PaymentResponseSchema = Type.Object({
    /** The submission time in UTC */
    submitTimeUtc: Type.String(),
    /** The payment options available */
    paymentOptions: PaymentOptionsSchema,
    /** The payment information */
    paymentInformation: PaymentInformationSchema,
    /** The unique identifier of the payment */
    id: Type.String(),
    /** The response message */
    message: Type.String(),
    /** The status of the payment */
    status: Type.String()
});

// Type exports
export type ApiResponseHeadersDTO = Static<typeof ApiResponseHeadersSchema>;
export type ApiResponseDTO<T = any> = Static<typeof ApiResponseSchema>;
export type PaymentResourceDTO = Static<typeof PaymentResourceSchema>;
export type PaymentOptionsDTO = Static<typeof PaymentOptionsSchema>;
export type PaymentMethodDTO = Static<typeof PaymentMethodSchema>;
export type PaymentTypeDTO = Static<typeof PaymentTypeSchema>;
export type PaymentInformationDTO = Static<typeof PaymentInformationSchema>;
export type PaymentResponseDTO = Static<typeof PaymentResponseSchema>;
