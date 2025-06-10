import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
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
import {
  PaymentIntentRequestSchema,
  PaymentIntentRequestSchemaDTO,
  PaymentIntentResponseSchema,
  PaymentIntentResponseSchemaDTO,
} from '../dtos/operations/payment-intents.dto';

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

        const result = await opts.paymentService.processWebhookNotification(request.body);

        appLogger.info(
          {
            paymentId: result.paymentId,
            status: result.status,
          },
          'Webhook processed successfully',
        );

        return reply.status(200).send({ received: true });
      } catch (error) {
        appLogger.error(
          { error: error instanceof Error ? error.message : 'Unknown error' },
          'Failed to process webhook notification',
        );

        // We return 200 even for errors to prevent Cybersource from retrying
        // But we log the error for monitoring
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
    '/webhooks/notifications',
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
          route: '/webhooks/notifications',
          method: 'GET',
          headers: request.headers,
          query: request.query,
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

  fastify.post<{
    Body: Record<string, unknown>;
    Reply: { received: boolean; timestamp: number; dateTime: string } | ErrorResponseDTO;
  }>(
    '/webhooks/process',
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
          route: '/webhooks/process',
          headers: request.headers,
          body: request.body,
        },
        '**** PROCESSING TRANSACTION STATUS ',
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
    Body: PaymentIntentRequestSchemaDTO;
    Reply: PaymentIntentResponseSchemaDTO;
    Params: { id: string };
  }>(
    '/payment-intents/:id',
    {
      preHandler: [
        opts.oauth2AuthHook.authenticate(),
        opts.authorizationHook.authorize('manage_project', 'manage_checkout_payment_intents'),
      ],
      schema: {
        params: {
          $id: 'paramsSchema',
          type: 'object',
          properties: {
            id: Type.String(),
          },
          required: ['id'],
        },
        body: PaymentIntentRequestSchema,
        response: {
          200: PaymentIntentResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const resp = await opts.paymentService.modifyPayment({
        paymentId: id,
        data: request.body,
      });

      return reply.status(200).send(resp);
    },
  );

  fastify.post<{
    Body: ProcessPaymentRequestDTO;
    Reply: { paymentReference: string; transactionId: string; status: string } | ErrorResponseDTO;
  }>(
    '/payments/process',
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
          401: Type.Object({
            error: Type.String(),
            message: Type.String(),
          }),
          404: Type.Object({
            error: Type.String(),
            message: Type.String(),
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
          paymentReference: payment.paymentInformation.paymentType.name,
          transactionId: payment.id,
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
