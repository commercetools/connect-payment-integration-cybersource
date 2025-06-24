import { type CartService } from  '@commercetools/connect-payments-sdk/dist/commercetools/types/cart.type';
import { type PaymentService } from  '@commercetools/connect-payments-sdk/dist/commercetools/types/payment.type';

export type AdyenPaymentServiceOptions = {
    ctCartService: CartService,
    ctPaymentService: PaymentService,
};

export type CreatePaymentRequest = {
}