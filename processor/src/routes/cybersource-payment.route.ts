import {FastifyInstance, FastifyPluginOptions} from 'fastify';
import {CybersourcePaymentService} from '../services/cybersource-payment.service';
import {
  CaptureContextAmountDetailsSchema,
  CaptureContextAmountDetailsSchemaType,
  CybersourcePaymentRequest,
  ErrorResponseDTO,
  ErrorResponseSchema,
  PaymentResponseDTO,
  PaymentResponseSchema,
} from '../dtos/cybersource/cybersource-payment.dto';
import {appLogger} from '../payment-sdk';
import {
  SessionHeaderAuthenticationHook,
  SessionQueryParamAuthenticationHook,
} from '@commercetools/connect-payments-sdk';
import {Type} from '@sinclair/typebox';

type PaymentRoutesOptions = {
    paymentService: CybersourcePaymentService;
    sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
    sessionQueryParamAuthHook: SessionQueryParamAuthenticationHook;
};

/**
 * IMPORTANT: The routes related to standard operations are defined in operation.route.ts:
 * - /operations/config - Configuration information
 * - /operations/payment-components - Supported payment components
 *
 * These are already configured and don't need to be redefined here.
 */

export async function cybersourcePaymentRoutes(
    fastify: FastifyInstance,
    opts: FastifyPluginOptions & PaymentRoutesOptions,
) {
    /**
     * Get available payment options from Cybersource
     */
    fastify.get<{ Reply: PaymentResponseDTO | ErrorResponseDTO }>(
        '/payment-options',
        {
            schema: {
                response: {
                    200: PaymentResponseSchema,
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [opts.sessionHeaderAuthHook.authenticate()],
        },
        async (request, reply) => {
            try {
                const resp = await opts.paymentService.getPaymentOptions();
                return reply.status(200).send(resp);
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to fetch payment options',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to fetch payment options',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Legacy payment components endpoint for backward compatibility
     */
    fastify.get(
        '/payment-components',
        {
            schema: {
                response: {
                    200: Type.Object({
                        dropins: Type.Array(
                            Type.Object({
                                type: Type.String(),
                            }),
                        ),
                        components: Type.Array(
                            Type.Object({
                                type: Type.String(),
                                subtypes: Type.Optional(Type.Array(Type.String())),
                            }),
                        ),
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [opts.sessionHeaderAuthHook.authenticate()],
        },
        async (request, reply) => {
            try {
                const components = await opts.paymentService.getSupportedPaymentComponents();

                // Log a deprecation warning
                appLogger.warn(
                    {path: '/payment-components'},
                    'Deprecated endpoint accessed. Please use /operations/payment-components instead.',
                );

                return reply.status(200).send(components);
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to fetch payment components',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to fetch payment components',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Process a payment with Cybersource
     */
    fastify.post<{
        Body: CybersourcePaymentRequest;
        Reply: { paymentReference: string; transactionId: string; status: string } | ErrorResponseDTO;
    }>(
        '/payments',
        {
            schema: {
                body: Type.Object({
                    clientReferenceInformation: Type.Object({
                        code: Type.String(),
                    }),
                    paymentInformation: Type.Object({
                        card: Type.Object({
                            number: Type.String(),
                            expirationMonth: Type.String(),
                            expirationYear: Type.String(),
                            securityCode: Type.Optional(Type.String()),
                        }),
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
                }),
                response: {
                    200: Type.Object({
                        paymentReference: Type.String(),
                        transactionId: Type.String(),
                        status: Type.String(),
                    }),
                    400: Type.Object({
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
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [
                (request, reply, done) => {
                    appLogger.info(
                        {
                            route: '/payments',
                            headers: {
                                'x-session-id': request.headers['x-session-id'] ? 'present' : 'missing',
                                'content-type': request.headers['content-type'],
                            },
                            body: {
                                clientReferenceInformation: request.body.clientReferenceInformation,
                                // Don't log full card details
                                paymentInformation: {
                                    card: {lastFour: request.body.paymentInformation?.card?.number?.slice(-4) || 'missing'},
                                },
                                // Don't log personal info
                                orderInformation: {
                                    amountDetails: request.body.orderInformation?.amountDetails,
                                },
                            },
                        },
                        'Payment request received',
                    );
                    done();
                },
                opts.sessionHeaderAuthHook.authenticate(),
            ],
        },
        async (request, reply) => {
            try {
                // Process the payment with Cybersource
                await opts.paymentService.processPayment(request.body);

                // Get the payment reference and create a payment in commercetools
                const payment = await opts.paymentService.createPayment(request.body);

                return reply.status(200).send({
                    paymentReference: payment.paymentReference,
                    transactionId: payment.transactionId,
                    status: payment.status,
                });
            } catch (error) {
                // Handle validation errors
                if (
                    error instanceof Error &&
                    (error.message.includes('required for field') || error.message.includes('is required'))
                ) {
                    const fieldName = error.message.match(/field ([a-zA-Z.]+)/)?.[1] || '';

                    appLogger.error({error: error.message, field: fieldName}, 'Payment validation error');

                    const errorResponse: ErrorResponseDTO & {
                        errors?: Array<{ code: string; message: string; field?: string }>;
                    } = {
                        error: 'Bad Request',
                        message: error.message,
                        errors: [
                            {
                                code: 'RequiredField',
                                message: error.message,
                                field: fieldName,
                            },
                        ],
                    };

                    return reply.status(400).send(errorResponse);
                }

                // Handle general errors
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to process payment',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to process payment',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Legacy configuration endpoint for backward compatibility
     */
    fastify.get(
        '/config',
        {
            schema: {
                response: {
                    200: Type.Object({
                        clientKey: Type.String(),
                        environment: Type.String(),
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [opts.sessionHeaderAuthHook.authenticate()],
        },
        async (request, reply) => {
            try {
                // Forward to the new endpoint
                const config = await opts.paymentService.config();

                // Log a deprecation warning
                appLogger.warn({path: '/config'}, 'Deprecated endpoint accessed. Please use /operations/config instead.');

                return reply.status(200).send(config);
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to fetch Cybersource configuration',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to fetch Cybersource configuration',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Create a payment session with Cybersource
     */
    fastify.post<{
        Body: { returnUrl?: string };
        Reply: { sessionData: { id: string; context: string }; paymentReference: string } | ErrorResponseDTO;
    }>(
        '/sessions',
        {
            schema: {
                body: Type.Object({
                    returnUrl: Type.Optional(Type.String()),
                }),
                response: {
                    200: Type.Object({
                        sessionData: Type.Object({
                            id: Type.String(),
                            context: Type.String(),
                        }),
                        paymentReference: Type.String(),
                    }),
                    401: ErrorResponseSchema,
                    404: ErrorResponseSchema,
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [
                (request, reply, done) => {
                    appLogger.info(
                        {
                            route: '/sessions',
                            headers: {
                                'x-session-id': request.headers['x-session-id'] ? 'present' : 'missing',
                                'content-type': request.headers['content-type'],
                            },
                            body: request.body,
                        },
                        'Session request received',
                    );
                    done();
                },
                opts.sessionHeaderAuthHook.authenticate(),
            ],
        },
        async (request, reply) => {
            try {
                appLogger.info({returnUrl: request.body.returnUrl}, 'Creating session');
                const session = await opts.paymentService.createSession(request.body);
                appLogger.info({paymentReference: session.paymentReference}, 'Session created successfully');
                return reply.status(200).send(session);
            } catch (error: unknown) {
                if (error instanceof Error && error.name === 'ErrorSessionNotActive') {
                    appLogger.error({error: error.message}, 'Session not active');
                    const errorResponse: ErrorResponseDTO = {
                        error: 'Session Not Active',
                        message: 'Your session has expired. Please refresh the page and try again.',
                    };
                    return reply.status(401).send(errorResponse);
                }

                if (error instanceof Error && error.name === 'ErrorCartNotFound') {
                    appLogger.error({error: error.message}, 'Cart not found');
                    const errorResponse: ErrorResponseDTO = {
                        error: 'Cart Not Found',
                        message: error.message,
                    };
                    return reply.status(404).send(errorResponse);
                }

                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to create payment session',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to create payment session',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Handle payment details after returning from Cybersource
     */
    fastify.get<{
        Reply: { redirectUrl: string } | ErrorResponseDTO;
        Querystring: {
            paymentReference: string;
            [key: string]: string;
        };
    }>(
        '/payments/details',
        {
            schema: {
                querystring: Type.Object({
                    paymentReference: Type.String(),
                }),
                response: {
                    200: Type.Object({
                        redirectUrl: Type.String(),
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [opts.sessionQueryParamAuthHook.authenticate()],
        },
        async (request, reply) => {
            try {
                const result = await opts.paymentService.confirmPayment({
                    paymentReference: request.query.paymentReference,
                });

                return reply.status(200).send(result);
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to process payment details',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to process payment details',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Webhook endpoint to receive notifications from Cybersource
     * This endpoint doesn't require session authentication as it's called by Cybersource
     */
    fastify.post<{
        Body: Record<string, unknown>;
        Reply: { received: boolean } | ErrorResponseDTO;
    }>(
        '/webhooks/cybersource',
        {
            schema: {
                body: Type.Object({}),
                response: {
                    200: Type.Object({
                        received: Type.Boolean(),
                    }),
                    400: ErrorResponseSchema,
                    500: ErrorResponseSchema,
                },
            },
        },
        async (request, reply) => {
            try {
                appLogger.info(
                    {
                        route: '/webhooks/cybersource',
                        headers: request.headers,
                        bodyPreview: JSON.stringify(request.body).substring(0, 200) + '...',
                    },
                    'Webhook notification received',
                );

                // Process the webhook notification
                const result = await opts.paymentService.processWebhookNotification(request.body);

                appLogger.info(
                    {
                        paymentId: result.paymentId,
                        status: result.status,
                    },
                    'Webhook processed successfully',
                );

                return reply.status(200).send({received: true});
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to process webhook notification',
                );

                // We return 200 even for errors to prevent Cybersource from retrying
                // But we log the error for monitoring
                return reply.status(200).send({received: true});
            }
        },
    );

    /**
     * Create a payment session with Cybersource through the operations path
     */
    fastify.post<{
        Body: { returnUrl?: string };
        Reply: { sessionData: { id: string; context: string }; paymentReference: string } | ErrorResponseDTO;
    }>(
        '/operations/sessions',
        {
            schema: {
                body: Type.Object({
                    returnUrl: Type.Optional(Type.String()),
                }),
                response: {
                    200: Type.Object({
                        sessionData: Type.Object({
                            id: Type.String(),
                            context: Type.String(),
                        }),
                        paymentReference: Type.String(),
                    }),
                    401: ErrorResponseSchema,
                    404: ErrorResponseSchema,
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [
                (request, reply, done) => {
                    appLogger.info(
                        {
                            route: '/operations/sessions',
                            headers: {
                                'x-session-id': request.headers['x-session-id'] ? 'present' : 'missing',
                                'content-type': request.headers['content-type'],
                            },
                            body: request.body,
                        },
                        'Session request received',
                    );
                    done();
                },
                opts.sessionHeaderAuthHook.authenticate(),
            ],
        },
        async (request, reply) => {
            try {
                appLogger.info({returnUrl: request.body.returnUrl}, 'Creating session');
                const session = await opts.paymentService.createSession(request.body);
                appLogger.info({paymentReference: session.paymentReference}, 'Session created successfully');
                return reply.status(200).send(session);
            } catch (error: unknown) {
                if (error instanceof Error && error.name === 'ErrorSessionNotActive') {
                    appLogger.error({error: error.message}, 'Session not active');
                    const errorResponse: ErrorResponseDTO = {
                        error: 'Session Not Active',
                        message: 'Your session has expired. Please refresh the page and try again.',
                    };
                    return reply.status(401).send(errorResponse);
                }

                if (error instanceof Error && error.name === 'ErrorCartNotFound') {
                    appLogger.error({error: error.message}, 'Cart not found');
                    const errorResponse: ErrorResponseDTO = {
                        error: 'Cart Not Found',
                        message: error.message,
                    };
                    return reply.status(404).send(errorResponse);
                }

                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to create payment session',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to create payment session',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Process a payment with Cybersource through the operations path
     */
    fastify.post<{
        Body: CybersourcePaymentRequest;
        Reply: { paymentReference: string; transactionId: string; status: string } | ErrorResponseDTO;
    }>(
        '/operations/payments',
        {
            schema: {
                body: Type.Object({
                    clientReferenceInformation: Type.Object({
                        code: Type.String(),
                    }),
                    paymentInformation: Type.Object({
                        card: Type.Object({
                            number: Type.String(),
                        }),
                    }),
                }),
                response: {
                    200: Type.Object({
                        paymentReference: Type.String(),
                        transactionId: Type.String(),
                        status: Type.String(),
                    }),
                    400: Type.Object({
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
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [
                (request, reply, done) => {
                    appLogger.info(
                        {
                            route: '/operations/payments',
                            headers: {
                                'x-session-id': request.headers['x-session-id'] ? 'present' : 'missing',
                                'content-type': request.headers['content-type'],
                            },
                            body: {
                                clientReferenceInformation: request.body.clientReferenceInformation,
                                tokenPresent: !!request.body.paymentInformation?.card?.number,
                            },
                        },
                        'Payment request received',
                    );
                    done();
                },
                opts.sessionHeaderAuthHook.authenticate(),
            ],
        },
        async (request, reply) => {
            try {
                // Process the payment with Cybersource
                await opts.paymentService.processPayment(request.body);

                // Get the payment reference and create a payment in commercetools
                const payment = await opts.paymentService.createPayment(request.body);

                return reply.status(200).send({
                    paymentReference: payment.paymentReference,
                    transactionId: payment.transactionId,
                    status: payment.status,
                });
            } catch (error) {
                // Handle validation errors
                if (
                    error instanceof Error &&
                    (error.message.includes('required for field') || error.message.includes('is required'))
                ) {
                    const fieldName = error.message.match(/field ([a-zA-Z.]+)/)?.[1] || '';

                    appLogger.error({error: error.message, field: fieldName}, 'Payment validation error');

                    const errorResponse: ErrorResponseDTO & {
                        errors?: Array<{ code: string; message: string; field?: string }>;
                    } = {
                        error: 'Bad Request',
                        message: error.message,
                        errors: [
                            {
                                code: 'RequiredField',
                                message: error.message,
                                field: fieldName,
                            },
                        ],
                    };

                    return reply.status(400).send(errorResponse);
                }

                // Handle general errors
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to process payment',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to process payment',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Process a digital wallet payment with Cybersource
     */
    fastify.post<{
        Body: {
            walletType: 'apple-pay' | 'google-pay';
            tokenData: string;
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
            clientReferenceInformation: {
                code: string;
            };
        };
        Reply: { paymentReference: string; transactionId: string; status: string } | ErrorResponseDTO;
    }>(
        '/operations/digital-wallet-payments',
        {
            schema: {
                body: Type.Object({
                    walletType: Type.Union([Type.Literal('apple-pay'), Type.Literal('google-pay')]),
                    tokenData: Type.String(),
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
                    clientReferenceInformation: Type.Object({
                        code: Type.String(),
                    }),
                }),
                response: {
                    200: Type.Object({
                        paymentReference: Type.String(),
                        transactionId: Type.String(),
                        status: Type.String(),
                    }),
                    400: Type.Object({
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
                    }),
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [
                (request, reply, done) => {
                    appLogger.info(
                        {
                            route: '/operations/digital-wallet-payments',
                            headers: {
                                'x-session-id': request.headers['x-session-id'] ? 'present' : 'missing',
                                'content-type': request.headers['content-type'],
                            },
                            body: {
                                walletType: request.body.walletType,
                                clientReferenceInformation: request.body.clientReferenceInformation,
                                tokenPresent: !!request.body.tokenData,
                                orderInformation: {
                                    amountDetails: request.body.orderInformation?.amountDetails,
                                },
                            },
                        },
                        'Digital wallet payment request received',
                    );
                    done();
                },
                opts.sessionHeaderAuthHook.authenticate(),
            ],
        },
        async (request, reply) => {
            try {
                // Process the digital wallet payment with Cybersource
                await opts.paymentService.processDigitalWalletPayment(request.body);

                // Get the payment reference and create a payment in commercetools
                const payment = await opts.paymentService.createPayment({
                    clientReferenceInformation: request.body.clientReferenceInformation,
                    orderInformation: request.body.orderInformation,
                    // Create a placeholder card info that will be updated with the token
                    paymentInformation: {
                        card: {
                            number: '0000000000000000', // This will be replaced by the token
                            expirationMonth: '12',
                            expirationYear: '2099',
                            securityCode: '000',
                        },
                    },
                });

                return reply.status(200).send({
                    paymentReference: payment.paymentReference,
                    transactionId: payment.transactionId,
                    status: payment.status,
                });
            } catch (error) {
                // Handle validation errors
                if (
                    error instanceof Error &&
                    (error.message.includes('required for field') || error.message.includes('is required'))
                ) {
                    const fieldName = error.message.match(/field ([a-zA-Z.]+)/)?.[1] || '';

                    appLogger.error(
                        {
                            error: error.message,
                            field: fieldName,
                        },
                        'Digital wallet payment validation error',
                    );

                    const errorResponse: ErrorResponseDTO & {
                        errors?: Array<{ code: string; message: string; field?: string }>;
                    } = {
                        error: 'Bad Request',
                        message: error.message,
                        errors: [
                            {
                                code: 'RequiredField',
                                message: error.message,
                                field: fieldName,
                            },
                        ],
                    };

                    return reply.status(400).send(errorResponse);
                }

                // Handle general errors
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Failed to process digital wallet payment',
                );
                const errorResponse: ErrorResponseDTO = {
                    error: 'Internal Server Error',
                    message: 'Failed to process digital wallet payment',
                };
                return reply.status(500).send(errorResponse);
            }
        },
    );

    /**
     * Get capture context from Cybersource
     */
    fastify.post<{
        Body: CaptureContextAmountDetailsSchemaType;
        Reply: { captureContext: string } | ErrorResponseDTO;
    }>(
        '/capture_context',
        {
            schema: {
                body: CaptureContextAmountDetailsSchema,
                response: {
                    200: Type.Object({
                        captureContext: Type.String(),
                    }),
                    400: ErrorResponseSchema,
                    500: ErrorResponseSchema,
                },
            },
            preHandler: [opts.sessionHeaderAuthHook.authenticate()],
        },
        async (request, reply) => {
            try {
                appLogger.info(
                    {
                        totalAmount: request.body.totalAmount,
                        currency: request.body.currency,
                        country: request.body.country,
                    },
                    'Processing capture context request',
                );

                const captureContext = await opts.paymentService.getUnifiedCheckoutCaptureContext(request.body);
                return reply.status(200).send({captureContext});
            } catch (error) {
                appLogger.error(
                    {error: error instanceof Error ? error.message : 'Unknown error'},
                    'Error getting capture context',
                );

                if (error instanceof Error && error.message.includes('validation failed')) {
                    return reply.status(400).send({
                        error: 'Bad Request',
                        message: error.message,
                    });
                }

                return reply.status(500).send({
                    error: 'Internal Server Error',
                    message: 'Failed to get capture context',
                });
            }
        },
    );
}
