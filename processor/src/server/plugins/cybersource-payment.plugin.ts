import type { FastifyInstance } from "fastify";
import { paymentSDK } from "../../payment-sdk";
import { cybersourcePaymentRoutes } from "../../routes/cybersource-payment.route";
import CybersourcePaymentService from "../../services/cybersource-payment.service";

export default async function (server: FastifyInstance) {
      const cybersourcePaymentService = new CybersourcePaymentService({
            ctCartService: paymentSDK.ctCartService,
            ctPaymentService: paymentSDK.ctPaymentService,
      });

      await server.register(cybersourcePaymentRoutes, {
            prefix: "/",
            paymentService: cybersourcePaymentService,
            sessionHeaderAuthHook: paymentSDK.sessionHeaderAuthHookFn,
            sessionQueryParamAuthHook: paymentSDK.sessionQueryParamAuthHookFn,
      });
}
