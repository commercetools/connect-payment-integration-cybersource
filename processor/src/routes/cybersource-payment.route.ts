import type { Payment } from "@commercetools/connect-payments-sdk";
import { Type } from "@sinclair/typebox";
import type { FastifyInstance, FastifyPluginOptions } from "fastify";
import {
      CaptureContextAmountDetailsSchema,
      type CaptureContextAmountDetailsSchemaType,
      type ErrorResponseDTO,
      ErrorResponseSchema,
      type PaymentRoutesOptions,
      ProcessPaymentRequestSchema,
      ProcessPaymentResponseSchema,
} from "../dtos/cybersource/cybersource-payment.dto";
import { appLogger } from "../payment-sdk";
import { handleRouteError } from "../utils/error-handler";

export async function cybersourcePaymentRoutes(
      fastify: FastifyInstance,
      opts: FastifyPluginOptions & PaymentRoutesOptions,
) {
      fastify.get<{
            Reply: { redirectUrl: string } | ErrorResponseDTO;
            Querystring: {
                  paymentReference: string;
                  [key: string]: string;
            };
      }>(
            "/payments/details",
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
                        return handleRouteError(error, reply, "processing payment details");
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
            "/webhooks/cybersource",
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
                                    route: "/webhooks/cybersource",
                                    headers: request.headers,
                                    bodyPreview: `${JSON.stringify(request.body).substring(0, 200)}...`,
                              },
                              "Webhook notification received",
                        );

                        return reply.status(200).send({ received: true });
                  } catch (error) {
                        // Log the error using our centralized classification but return 200
                        // to prevent Cybersource from retrying
                        appLogger.error(
                              {
                                    error: error instanceof Error ? error.message : "Unknown error",
                                    context: "processing webhook notification",
                              },
                              "Failed to process webhook notification",
                        );

                        return reply.status(200).send({ received: true });
                  }
            },
      );

      fastify.get<{
            Body: Record<string, unknown>;
            Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
            Querystring: {
                  healthCheck?: string;
                  [key: string]: string | undefined;
            };
      }>(
            "/webhooks/notifications",
            {
                  schema: {
                        querystring: Type.Object({
                              healthCheck: Type.Optional(Type.String()),
                        }),
                        response: {
                              200: Type.Object({
                                    received: Type.Boolean(),
                                    timestamp: Type.Number(),
                                    dateTime: Type.String(),
                              }),
                        },
                  },
            },
            async (request, reply) => {
                  appLogger.info(
                        {
                              route: "/webhooks/notifications",
                              method: "GET",
                              headers: request.headers,
                              query: request.query,
                        },
                        "Webhook notification health check received",
                  );

                  const now = new Date();
                  return reply.status(200).send({
                        received: true,
                        timestamp: now.getTime(),
                        dateTime: now.toISOString(),
                  });
            },
      );

      fastify.post<{
            Body: Record<string, unknown>;
            Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
      }>(
            "/webhooks/notifications",
            {
                  schema: {
                        response: {
                              200: Type.Object({
                                    received: Type.Boolean(),
                                    timestamp: Type.Number(),
                                    dateTime: Type.String(),
                              }),
                        },
                  },
            },
            async (request, reply) => {
                  appLogger.info(
                        {
                              route: "/webhooks/notifications",
                              headers: request.headers,
                              body: request.body,
                        },
                        "Webhook notification received",
                  );

                  const now = new Date();
                  return reply.status(200).send({
                        received: true,
                        timestamp: now.getTime(),
                        dateTime: now.toISOString(),
                  });
            },
      );

      fastify.post<{
            Body: Record<string, unknown>;
            Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
      }>(
            "/webhooks/process",
            {
                  schema: {
                        response: {
                              200: Type.Object({
                                    received: Type.Boolean(),
                                    timestamp: Type.Number(),
                                    dateTime: Type.String(),
                              }),
                        },
                  },
            },
            async (request, reply) => {
                  appLogger.info(
                        {
                              route: "/webhooks/process",
                              headers: request.headers,
                              body: request.body,
                        },
                        "**** PROCESSING TRANSACTION STATUS ",
                  );

                  const now = new Date();
                  return reply.status(200).send({
                        received: true,
                        timestamp: now.getTime(),
                        dateTime: now.toISOString(),
                  });
            },
      );

      fastify.post<{
            Body: CaptureContextAmountDetailsSchemaType;
            Reply: { captureContext: string } | ErrorResponseDTO;
      }>(
            "/uc_capture_context",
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
                              "Processing capture context request",
                        );

                        const captureContext = await opts.paymentService.actionGetUnifiedCheckoutCaptureContext(
                              request.body,
                        );
                        return reply.status(200).send({ captureContext });
                  } catch (error) {
                        return handleRouteError(error, reply, "getting unified capture context");
                  }
            },
      );

      fastify.post<{
            Body: CaptureContextAmountDetailsSchemaType;
            Reply: { captureContext: string } | ErrorResponseDTO;
      }>(
            "/capture_context",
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
                              "Processing capture context request",
                        );

                        const captureContext = await opts.paymentService.actionGetCheckoutCaptureContext(request.body);
                        return reply.status(200).send({ captureContext });
                  } catch (error) {
                        return handleRouteError(error, reply, "getting capture context");
                  }
            },
      );

      fastify.post<{
            Body: typeof ProcessPaymentRequestSchema;
            Reply: { payment: Payment } | ErrorResponseDTO;
      }>(
            "/process",
            {
                  schema: {
                        body: ProcessPaymentRequestSchema,
                        response: {
                              200: ProcessPaymentResponseSchema,
                              400: ErrorResponseSchema,
                              500: ErrorResponseSchema,
                        },
                  },
                  preHandler: [opts.sessionHeaderAuthHook.authenticate()],
            },
            async (request, reply) => {
                  try {
                        const payment = await opts.paymentService.createCommercetoolsPayment(
                              request.body.transientToken,
                        );

                        return reply.status(200).send({ payment });
                  } catch (error) {
                        return handleRouteError(error, reply, "processing payment");
                  }
            },
      );

      fastify.post<{
            Body: typeof ProcessPaymentRequestSchema;
            Reply: { payment: Payment } | ErrorResponseDTO;
      }>(
            "/authorize",
            {
                  schema: {
                        body: ProcessPaymentRequestSchema,
                        response: {
                              200: ProcessPaymentResponseSchema,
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
                                    transientToken: "***",
                                    captureContentToken: "***",
                                    hasBillTo: !!request.body.billTo,
                                    hasShipTo: !!request.body.shipTo,
                              },
                              "Processing payment request",
                        );

                        const payment = await opts.paymentService.createCommercetoolsPayment(
                              request.body.captureContentToken,
                              request.body.billTo,
                              request.body.shipTo,
                        );

                        return reply.status(200).send({ payment });
                  } catch (error) {
                        return handleRouteError(error, reply, "processing payment authorization");
                  }
            },
      );
}
