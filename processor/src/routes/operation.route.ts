import { Type } from "@sinclair/typebox";
import type { FastifyInstance, FastifyPluginOptions } from "fastify";
import type { ErrorResponseDTO } from "../dtos/cybersource/cybersource-payment.dto";
import { ErrorResponseSchema } from "../dtos/cybersource/cybersource-payment.dto";
import {
  ConfigResponseSchema,
  type ConfigResponseSchemaDTO,
} from "../dtos/operations/config.dto";
import { SupportedPaymentComponentsSchema } from "../dtos/operations/payment-componets.dto";
import {
  PaymentIntentRequestSchema,
  type PaymentIntentRequestSchemaDTO,
  PaymentIntentResponseSchema,
  type PaymentIntentResponseSchemaDTO,
} from "../dtos/operations/payment-intents.dto";
import {
  StatusResponseSchema,
  type StatusResponseSchemaDTO,
} from "../dtos/operations/status.dto";
import type { ModifyPayment } from "../services/types/operation.type";

export const operationsRoute = async (
  fastify: FastifyInstance,
  opts: FastifyPluginOptions,
) => {
  fastify.get<{ Reply: ConfigResponseSchemaDTO | ErrorResponseDTO }>(
    "/config",
    {
      preHandler: [opts.sessionHeaderAuthHook.authenticate()],
      schema: {
        response: {
          200: ConfigResponseSchema,
          400: ErrorResponseSchema,
          500: ErrorResponseSchema,
        },
      },
    },
    async (_, reply) => {
      const config = await opts.paymentService.config();
      reply.code(200).send(config);
    },
  );

  fastify.get<{ Reply: StatusResponseSchemaDTO | ErrorResponseDTO }>(
    "/status",
    {
      preHandler: [opts.sessionHeaderAuthHook.authenticate()],
      schema: {
        response: {
          200: StatusResponseSchema,
          400: ErrorResponseSchema,
          500: ErrorResponseSchema,
        },
      },
    },
    async (_, reply) => {
      const status = await opts.paymentService.status();
      reply.code(200).send(status);
    },
  );

  fastify.get(
    "/payment-components",
    {
      preHandler: [opts.jwtAuthHook.authenticate()],
      schema: {
        response: {
          200: SupportedPaymentComponentsSchema,
          400: ErrorResponseSchema,
          500: ErrorResponseSchema,
        },
      },
    },
    async (_, reply) => {
      const result = await opts.paymentService.getSupportedPaymentComponents();
      reply.code(200).send(result);
    },
  );

  fastify.post<{
    Body: PaymentIntentRequestSchemaDTO;
    Reply: PaymentIntentResponseSchemaDTO | ErrorResponseDTO;
    Params: { id: string };
  }>(
    "/payment-intents/:id",
    {
      preHandler: [
        opts.oauth2AuthHook.authenticate(),
        opts.authorizationHook.authorize(
          "manage_project",
          "manage_checkout_payment_intents",
        ),
      ],
      schema: {
        params: {
          $id: "paramsSchema",
          type: "object",
          properties: {
            id: Type.String(),
          },
          required: ["id"],
        },
        body: PaymentIntentRequestSchema,
        response: {
          200: PaymentIntentResponseSchema,
          400: ErrorResponseSchema,
          500: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const options: ModifyPayment = {
        paymentId: id,
        data: request.body,
      };

      const resp = await opts.paymentService.modifyPayment(options);

      return reply.status(200).send(resp);
    },
  );
};
