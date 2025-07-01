import { paymentSDK } from "../payment-sdk";
import CybersourcePaymentService from "../services/cybersource-payment.service";

const paymentService = new CybersourcePaymentService({
      ctCartService: paymentSDK.ctCartService,
      ctPaymentService: paymentSDK.ctPaymentService,
});

export const app = {
      services: {
            paymentService,
      },
};
