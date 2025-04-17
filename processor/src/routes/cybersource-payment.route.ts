import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { CybersourcePaymentService } from '../services/cybersource-payment.service';
import {
  ErrorResponseDTO,
  ErrorResponseSchema,
  PaymentResponseDTO,
  PaymentResponseSchema,
} from '../dtos/cybersource/cybersource-payment.dto';
import { appLogger } from '../payment-sdk';
import { SessionHeaderAuthenticationHook } from '@commercetools/connect-payments-sdk';

type PaymentRoutesOptions = {
  paymentService: CybersourcePaymentService;
  sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
};

export async function cybersourcePaymentRoutes(
  fastify: FastifyInstance,
  opts: FastifyPluginOptions & PaymentRoutesOptions,
) {

  fastify.get<{ Reply: PaymentResponseDTO | ErrorResponseDTO }>(
    '/',
    {
      schema: {
        response: {
          200: PaymentResponseSchema,
          500: ErrorResponseSchema,
        },
      }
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
}
