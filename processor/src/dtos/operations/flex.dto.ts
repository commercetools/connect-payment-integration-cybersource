import { Static, Type } from '@sinclair/typebox';

export const FlexCaptureContextResponseSchema = Type.Object({
    captureContext: Type.String(),
});

export type FlexCaptureContextResponseDTO = Static<typeof FlexCaptureContextResponseSchema>;

export const FlexTokenPaymentRequestSchema = Type.Object({
    clientReferenceInformation: Type.Object({
        code: Type.String(),
    }),
    tokenInformation: Type.Object({
        transientToken: Type.String(),
    }),
    orderInformation: Type.Object({
        amountDetails: Type.Object({
            totalAmount: Type.String(),
            currency: Type.String(),
        }),
        billTo: Type.Object({
            firstName: Type.String(),
            lastName: Type.String(),
            address1: Type.String(),
            locality: Type.String(),
            administrativeArea: Type.String(),
            postalCode: Type.String(),
            country: Type.String(),
            email: Type.String(),
            phoneNumber: Type.String(),
        }),
    }),
});

export type FlexTokenPaymentRequestDTO = Static<typeof FlexTokenPaymentRequestSchema>;

export const FlexTokenPaymentResponseSchema = Type.Object({
    paymentReference: Type.String(),
    transactionId: Type.String(),
    status: Type.String(),
});

export type FlexTokenPaymentResponseDTO = Static<typeof FlexTokenPaymentResponseSchema>;
