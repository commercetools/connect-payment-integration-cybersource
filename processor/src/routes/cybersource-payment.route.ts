import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import CybersourcePaymentService from '../services/cybersource-payment.service';

import {
  CaptureContextAmountDetailsSchema,
  CaptureContextAmountDetailsSchemaType,
  ErrorResponseDTO,
  ErrorResponseSchema,
  PaymentResponseDTO,
  PaymentResponseSchema,
  ProcessPaymentRequestDTO,
  ProcessPaymentRequestSchema,
} from '../dtos/cybersource/cybersource-payment.dto';
import { appLogger } from '../payment-sdk';
import {
  SessionHeaderAuthenticationHook,
  SessionQueryParamAuthenticationHook,
} from '@commercetools/connect-payments-sdk';
import { Type } from '@sinclair/typebox';

type PaymentRoutesOptions = {
  paymentService: CybersourcePaymentService;
  sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
  sessionQueryParamAuthHook: SessionQueryParamAuthenticationHook;
};

export async function cybersourcePaymentRoutes(
  fastify: FastifyInstance,
  opts: FastifyPluginOptions & PaymentRoutesOptions,
) {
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
          { error: error instanceof Error ? error.message : 'Unknown error' },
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
          { error: error instanceof Error ? error.message : 'Unknown error' },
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
  fastify.get<{
    Body: Record<string, unknown>;
    Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
  }>(
    '/webhooks/health',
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
          route: '/webhooks/health',
          headers: request.headers,
        },
        'Webhook notification health check received',
      );

      const now = new Date();
      return reply.status(200).send({
        received: true,
        timestamp: now.getTime(),
        dateTime: now.toISOString(),
      });
    },
  );

  /**
   * Webhook endpoint to receive notifications from Cybersource
   * This endpoint doesn't require session authentication as it's called by Cybersource
   */
  fastify.post<{
    Body: Record<string, unknown>;
    Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
  }>(
    '/webhooks/notifications',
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
          route: '/webhooks/notifications',
          headers: request.headers,
          body: request.body,
        },
        'Webhook notification received',
      );

      const now = new Date();
      return reply.status(200).send({
        received: true,
        timestamp: now.getTime(),
        dateTime: now.toISOString(),
      });
    },
  );

  /**
   * Process a payment with Cybersource through the operations path
   */
  fastify.post<{
    Body: ProcessPaymentRequestDTO;
    Reply: { paymentReference: string; transactionId: string; status: string } | ErrorResponseDTO;
  }>(
    '/payments',
    {
      schema: {
        body: ProcessPaymentRequestSchema,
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
      preHandler: [opts.sessionHeaderAuthHook.authenticate()],
    },
    async (request, reply) => {
      try {
        const payment = await opts.paymentService.actionProcessPayment(request.body);

        return reply.status(200).send({
          paymentReference: payment.paymentReference,
          transactionId: payment.transactionId,
          status: payment.status,
        });
      } catch (error) {
        return opts.paymentService.handleCybersourceError(error, reply);
      }
    },
  );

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

        const captureContext = await opts.paymentService.actionGetUnifiedCheckoutCaptureContext(request.body);
        return reply.status(200).send({ captureContext });
      } catch (error) {
        appLogger.error(
          { error: error instanceof Error ? error.message : 'Unknown error' },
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
