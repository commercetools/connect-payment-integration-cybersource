import type { ConfigResponseSchemaDTO } from "../../dtos/operations/config.dto";
import type {
      AmountSchemaDTO,
      PaymentIntentRequestSchemaDTO,
      PaymentModificationStatus,
} from "../../dtos/operations/payment-intents.dto";
import type { StatusResponseSchemaDTO } from "../../dtos/operations/status.dto";
import type { Payment } from "@commercetools/connect-payments-sdk/dist/commercetools";

export type CapturePaymentRequest = {
      amount: AmountSchemaDTO;
      payment: Payment;
      merchantReference?: string;
};

export type CancelPaymentRequest = {
      payment: Payment;
      merchantReference?: string;
      reason?: string;
};

export type RefundPaymentRequest = {
      amount: AmountSchemaDTO;
      payment: Payment;
      merchantReference?: string;
};

export type PaymentProviderModificationResponse = {
      outcome: PaymentModificationStatus;
      pspReference: string;
};

export type ConfigResponse = ConfigResponseSchemaDTO;

export type StatusResponse = StatusResponseSchemaDTO;

export type ModifyPayment = {
      paymentId: string;
      data: PaymentIntentRequestSchemaDTO;
};
