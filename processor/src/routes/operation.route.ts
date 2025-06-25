import type {
	AuthorityAuthorizationHook,
	JWTAuthenticationHook,
	Oauth2AuthenticationHook,
	SessionHeaderAuthenticationHook,
	SessionQueryParamAuthenticationHook,
} from "@commercetools/connect-payments-sdk";
import { Type } from "@sinclair/typebox";
import type { FastifyInstance, FastifyPluginOptions } from "fastify";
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
import CybersourcePaymentService from "../services/cybersource-payment.service";

type PaymentRoutesOptions = {
	paymentService: CybersourcePaymentService;
	sessionHeaderAuthHook: SessionHeaderAuthenticationHook;
	sessionQueryParamAuthHook: SessionQueryParamAuthenticationHook;
};

export const operationsRoute = async (
	fastify: FastifyInstance,
	opts: FastifyPluginOptions,
) => {
	fastify.get<{ Reply: ConfigResponseSchemaDTO }>(
		"/config",
		{
			preHandler: [opts.sessionHeaderAuthHook.authenticate()],
			schema: {
				response: {
					200: ConfigResponseSchema,
				},
			},
		},
		async (_, reply) => {
			const config = await opts.paymentService.config();
			reply.code(200).send(config);
		},
	);

	fastify.get<{ Reply: StatusResponseSchemaDTO }>(
		"/status",
		{
			preHandler: [opts.sessionHeaderAuthHook.authenticate()],
			schema: {
				response: {
					200: StatusResponseSchema,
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
		Reply: PaymentIntentResponseSchemaDTO;
		Params: { id: string };
	}>(
		"/payment-intents/:id",
		{
			preHandler: [opts.sessionHeaderAuthHook.authenticate()],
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
