import {
  Cart,
  CommercetoolsCartService,
  CommercetoolsPaymentService,
  healthCheckCommercetoolsPermissions,
  statusHandler,
  TransactionState,
  TransactionType,
} from '@commercetools/connect-payments-sdk';
import {
  CancelPaymentRequest,
  CapturePaymentRequest,
  ConfigResponse,
  PaymentProviderModificationResponse,
  RefundPaymentRequest,
  StatusResponse,
} from './types/operation.type';

import { SupportedPaymentComponentsSchemaDTO } from '../dtos/operations/payment-componets.dto';
import { PaymentModificationStatus } from '../dtos/operations/payment-intents.dto';
import packageJSON from '../../package.json';
import {
  CaptureContextAmountDetailsSchemaType,
  CybersourceCaptureContext,
  CybersourcePaymentResponse,
  CybersourceTransactionDTO,
  ErrorResponseDTO,
  PaymentResponseDTO,
  ProcessPaymentRequestDTO,
} from '../dtos/cybersource/cybersource-payment.dto';

import AbstractPaymentService from './abstract-payment.service';
import { getConfig } from '../config/config';
import { appLogger, paymentSDK } from '../payment-sdk';
import { randomUUID } from 'crypto';
import { TransactionDraftDTO, TransactionResponseDTO } from '../dtos/operations/transaction.dto';
import { CybersourceClient } from '../config/cybersource.client';
import { ExtendedPayment } from '../dtos/operations/payment-types.dto';
import { getCartIdFromContext, getPaymentInterfaceFromContext } from '../libs/fastify/context/context';
import { FastifyReply } from 'fastify';

export type CybersourcePaymentServiceOptions = {
  ctCartService: CommercetoolsCartService;
  ctPaymentService: CommercetoolsPaymentService;
  cybersourceClient?: CybersourceClient;
};

export default class CybersourcePaymentService extends AbstractPaymentService {
  private readonly cybersourceClient: CybersourceClient;

  constructor(opts: CybersourcePaymentServiceOptions) {
    super(opts.ctCartService, opts.ctPaymentService);
    this.cybersourceClient =
      opts.cybersourceClient ||
      new CybersourceClient({
        merchantId: getConfig().cybersourceMerchantId,
        cybersourceSecretKey: getConfig().cybersourceSecretKey,
        cybersourceKeyId: getConfig().cybersourceKeyId,
        environment: getConfig().cyberSourceEnvironment || 'test',
      });
  }

  /**
   * Get payment options from Cybersource
   *
   * @returns Promise with payment options data
   */
  public async getPaymentOptions(): Promise<PaymentResponseDTO> {
    try {
      const response = await this.cybersourceClient.get<PaymentResponseDTO>('/payments');
      return response.data;
    } catch (error: unknown) {
      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to fetch payment options',
      );
      //TODO:: Add real error handling
      throw new Error('Unable to fetch payment options from Cybersource');
    }
  }

  public async actionGetPaymentDetails(id: string): Promise<Record<string, unknown>> {
    try {
      if (!id) {
        throw new Error('Payment ID is required');
      }

      const response = await this.cybersourceClient.get(`/up/v1/payment-details/${id}`);

      appLogger.info(
        {
          paymentId: id,
          statusCode: response.statusCode,
        },
        'Retrieved payment details successfully',
      );

      return response.data;
    } catch (error: unknown) {
      appLogger.error(
        {
          paymentId: id,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        'Failed to fetch payment details',
      );

      throw error;
    }
  }

  public async config(): Promise<ConfigResponse> {
    const config = getConfig();
    return {
      clientKey: config.cybersourceSecretKey,
      environment: config.cyberSourceEnvironment,
    };
  }

  async actionGetUnifiedCheckoutCaptureContext(request: CaptureContextAmountDetailsSchemaType): Promise<string> {
    try {
      const targetOrigin = getConfig().cybersourceTargetOrigin as string;
      const captureContextRequest: CybersourceCaptureContext = {
        clientVersion: '0.26',
        targetOrigins: [`https://${targetOrigin}`],
        allowedCardNetworks: this.getAllowedCardNetworks(),
        allowedPaymentTypes: this.getAllowedPaymentTypes(),
        country: request.country || 'US',
        locale: 'en_US',
        captureMandate: {
          billingType: 'FULL',
          requestEmail: true,
          requestPhone: true,
          requestShipping: true,
          showAcceptedNetworkIcons: true,
        },
        completeMandate: {
          type: 'AUTH',
          decisionManager: true,
        },
        orderInformation: {
          amountDetails: {
            totalAmount: request.totalAmount,
            currency: request.currency,
          },
          ...(request.billTo && { billTo: request.billTo }),
        },
      };

      const response = await this.cybersourceClient.post<string>('/up/v1/capture-contexts', captureContextRequest);

      const commercetoolsPayment = await this.createCommercetoolsPayment();

      appLogger.info(
        {
          statusCode: response.statusCode,
          headers: response.headers,
          data: response.data,
          paymentReference: commercetoolsPayment,
        },
        'Capture Context Response',
      );

      return response.data;
    } catch (error) {
      appLogger.error(
        {
          message: error instanceof Error ? error.message : 'Unknown error',
          error,
        },
        'Capture Context Error',
      );
      throw error;
    }
  }

  public async status(): Promise<StatusResponse> {
    const config = getConfig();
    const handler = await statusHandler({
      timeout: config.healthCheckTimeout,
      log: appLogger,
      checks: [
        healthCheckCommercetoolsPermissions({
          requiredPermissions: [
            'manage_payments',
            'view_sessions',
            'view_api_clients',
            'manage_orders',
            'introspect_oauth_tokens',
            'manage_checkout_payment_intents',
            'manage_types',
          ],
          ctAuthorizationService: paymentSDK.ctAuthorizationService,
          projectKey: config.projectKey,
        }),
        async () => {
          try {
            const response = await this.cybersourceClient.get<PaymentResponseDTO>('/payments');
            return {
              name: 'Cybersource API Status',
              status: 'UP',
              message: 'Cybersource API is accessible',
              details: {
                paymentOptions: response.data.paymentOptions,
              },
            };
          } catch (e) {
            return {
              name: 'Cybersource API Status',
              status: 'DOWN',
              message: 'Unable to connect to Cybersource API',
              details: {
                error: e instanceof Error ? e.message : 'Unknown error',
              },
            };
          }
        },

        () => {
          const { cybersourceMerchantId, cybersourceSecretKey, cyberSourceEnvironment, cybersourceKeyId } = config;
          const hasRequiredConfig =
            Boolean(cybersourceMerchantId) &&
            Boolean(cybersourceSecretKey) &&
            Boolean(cybersourceKeyId) &&
            Boolean(cyberSourceEnvironment);

          return {
            name: 'Cybersource Configuration Check',
            status: hasRequiredConfig ? 'UP' : 'DOWN',
            ...(hasRequiredConfig
              ? {
                  message: 'Cybersource configuration is complete',
                }
              : {
                  message: 'Cybersource configuration is incomplete. Please check your environment variables.',
                  details: {
                    error: 'Missing required Cybersource configuration variables',
                    missingFields: [
                      !cybersourceMerchantId && 'CYBERSOURCE_MERCHANT_ID',
                      !cybersourceSecretKey && 'CYBERSOURCE_SECRET_KEY',
                      !cybersourceKeyId && 'CYBERSOURCE_KEY_ID',
                      !cyberSourceEnvironment && 'CYBERSOURCE_ENVIRONMENT',
                    ].filter(Boolean),
                  },
                }),
          };
        },
      ],
      metadataFn: async () => ({
        name: packageJSON.name,
        description: packageJSON.description,
        '@commercetools/connect-payments-sdk': packageJSON.dependencies['@commercetools/connect-payments-sdk'],
        axios: packageJSON.dependencies['axios'],
      }),
    })();

    return handler.body;
  }

  public async getSupportedPaymentComponents(): Promise<SupportedPaymentComponentsSchemaDTO> {
    try {
      return {
        // Support for embedded dropin
        dropins: [
          {
            type: 'embedded',
          },
        ],
        // Support for card payments and digital wallets
        components: [
          {
            type: 'card',
          },
          {
            type: 'digital-wallet',
            subtypes: ['apple-pay', 'google-pay'],
          },
          {
            type: 'alternative',
            subtypes: ['klarna', 'paypal'],
          },
        ],
      };
    } catch (error) {
      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to fetch payment components',
      );
      throw new Error('Failed to fetch payment components');
    }
  }

  public async capturePayment(request: CapturePaymentRequest): Promise<PaymentProviderModificationResponse> {
    try {
      const payment = request.payment as ExtendedPayment;
      const captureRequest = {
        clientReferenceInformation: {
          code: payment.id,
        },
        paymentInformation: {
          card: {
            number: payment.paymentMethodInfo?.card?.number || '',
            expirationMonth: payment.paymentMethodInfo?.card?.expirationMonth || '',
            expirationYear: payment.paymentMethodInfo?.card?.expirationYear || '',
          },
        },
        orderInformation: {
          amountDetails: {
            totalAmount: (request.amount.centAmount / 100).toFixed(2),
            currency: request.amount.currencyCode,
          },
          billTo: {
            firstName: payment.customFields?.fields?.firstName || '',
            lastName: payment.customFields?.fields?.lastName || '',
            address1: payment.customFields?.fields?.address1 || '',
            locality: payment.customFields?.fields?.locality || '',
            administrativeArea: payment.customFields?.fields?.administrativeArea || '',
            postalCode: payment.customFields?.fields?.postalCode || '',
            country: payment.customFields?.fields?.country || '',
            email: payment.customFields?.fields?.email || '',
            phoneNumber: payment.customFields?.fields?.phoneNumber || '',
          },
        },
      };

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
        `/pts/v2/payments/${request.payment.interfaceId}/captures`,
        captureRequest,
      );

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment captured successfully',
      );

      return {
        outcome: this.convertCybersourceStatusToOutcome(response.data.processingInformation?.status),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to capture payment');
      throw new Error('Unable to capture payment with Cybersource');
    }
  }

  public async cancelPayment(request: CancelPaymentRequest): Promise<PaymentProviderModificationResponse> {
    try {
      const payment = request.payment as ExtendedPayment;
      const voidRequest = {
        clientReferenceInformation: {
          code: payment.id,
        },
      };

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
        `/pts/v2/payments/${payment.interfaceId}/voids`,
        voidRequest,
      );

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment cancelled successfully',
      );

      return {
        outcome: this.convertCybersourceStatusToOutcome(response.data.processingInformation?.status),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to cancel payment');
      throw new Error('Unable to cancel payment with Cybersource');
    }
  }

  public async refundPayment(request: RefundPaymentRequest): Promise<PaymentProviderModificationResponse> {
    try {
      const payment = request.payment as ExtendedPayment;
      const refundRequest = {
        clientReferenceInformation: {
          code: payment.id,
        },
        orderInformation: {
          amountDetails: {
            totalAmount: (request.amount.centAmount / 100).toFixed(2),
            currency: request.amount.currencyCode,
          },
        },
      };

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
        `/pts/v2/payments/${payment.interfaceId}/refunds`,
        refundRequest,
      );

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment refunded successfully',
      );

      return {
        outcome: this.convertCybersourceStatusToOutcome(response.data.processingInformation?.status),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to refund payment');
      throw new Error('Unable to refund payment with Cybersource');
    }
  }

  async createCommercetoolsPayment() {
    try {
      const cartId = getCartIdFromContext();

      if (!cartId) {
        const error = new Error('Session not active or missing cart ID');
        error.name = 'ErrorSessionNotActive';
        throw error;
      }

      const ctCart = await this.ctCartService.getCart({
        id: cartId,
      });

      const amountPlanned = await this.ctCartService.getPaymentAmount({
        cart: ctCart,
      });

      const ctPayment = await this.ctPaymentService.createPayment({
        amountPlanned,
        paymentMethodInfo: {
          paymentInterface: getPaymentInterfaceFromContext() || 'cybersource',
        },
        ...(ctCart.customerId && {
          customer: {
            typeId: 'customer',
            id: ctCart.customerId,
          },
        }),
        ...(!ctCart.customerId &&
          ctCart.anonymousId && {
            anonymousId: ctCart.anonymousId,
          }),
      });

      await this.ctCartService.addPayment({
        resource: {
          id: ctCart.id,
          version: ctCart.version,
        },
        paymentId: ctPayment.id,
      });

      return ctPayment;
    } catch (error) {
      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to create commercetools payment',
      );
      throw new Error('Unable to create commercetools payment');
    }
  }

  public async actionProcessPayment(payment: ProcessPaymentRequestDTO) {
    // const transactionDetails = await this.getPaymentInformationFromCybersource(payment.transientToken);
    const transactionDetails = await this.getPaymentDetailsFromCybersource(payment.transientToken);

    // console.log('Transaction Details:', transactionDetails);
    console.log('transactionD Details:', transactionDetails);

    // const cartId = getCartIdFromContext();

    // if (!cartId) {
    //   const error = new Error('Session not active or missing cart ID');
    //   error.name = 'ErrorSessionNotActive';
    //   throw error;
    // }

    // const ctCart = await this.ctCartService.getCart({
    //   id: cartId,
    // });

    // let amountPlanned;
    // try {
    //   amountPlanned = await this.ctCartService.getPaymentAmount({
    //     cart: ctCart,
    //   });
    // } catch (error) {
    //   if (error instanceof Error) {
    //     if (error.message.includes('cart has already been paid')) {
    //       error.name = 'ErrorCartAlreadyPaid';
    //     } else {
    //       error.name = 'ErrorPaymentAmount';
    //     }
    //   }
    //   throw error;
    // }

    // try {
    //   await this.ctCartService.addPayment({
    //     resource: {
    //       id: ctCart.id,
    //       version: ctCart.version,
    //     },
    //     paymentId: ctPayment.id,
    //   });
    // } catch (error) {
    //   if (error instanceof Error) {
    //     error.name = 'ErrorAddPayment';
    //     appLogger.error({ error: error.message }, 'Failed to add payment to cart');
    //   }
    //   throw error;
    // }

    // const paymentRequest = {
    //   clientReferenceInformation: {
    //     code: ctPayment.id,
    //   },
    //   processingInformation: {
    //     capture: true,
    //   },
    //   orderInformation: {
    //     amountDetails: {
    //       totalAmount: (amountPlanned.centAmount / Math.pow(10, amountPlanned.fractionDigits)).toFixed(
    //         amountPlanned.fractionDigits,
    //       ),
    //       currency: amountPlanned.currencyCode,
    //     },
    //     billTo: payment.billTo || {
    //       firstName: ctCart.shippingAddress?.firstName || 'Not',
    //       lastName: ctCart.shippingAddress?.lastName || 'Provided',
    //       address1: ctCart.shippingAddress?.streetName || 'Not Provided',
    //       locality: ctCart.shippingAddress?.city || 'Not Provided',
    //       administrativeArea: ctCart.shippingAddress?.state || 'NA',
    //       postalCode: ctCart.shippingAddress?.postalCode || '00000',
    //       country: ctCart.shippingAddress?.country || ctCart.country || 'US',
    //       email: ctCart.customerEmail,
    //     },
    //   },
    // };

    // let response;
    // try {
    //   response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
    //     `/pts/v2/payments/${payment.transientToken}/captures`,
    //     paymentRequest,
    //   );

    //   appLogger.info(
    //     {
    //       paymentId: response.data.id,
    //       status: response.data.status,
    //       reasonCode: response.data.processingInformation?.reasonCode,
    //     },
    //     'Payment created successfully',
    //   );
    // } catch (error) {
    //   if (error instanceof Error) {
    //     error.name = 'ErrorCybersource';
    //     appLogger.error({ error: error.message }, 'Failed to process payment with Cybersource');
    //   }
    //   throw error;
    // }

    // try {
    //   await this.ctPaymentService.updatePayment({
    //     id: ctPayment.id,
    //     pspReference: response.data.id,
    //     transaction: {
    //       type: 'Authorization',
    //       amount: amountPlanned,
    //       interactionId: response.data.id,
    //       state: this.convertCybersourceStatusToTransactionState(response.data.status),
    //     },
    //   });
    // } catch (error) {
    //   if (error instanceof Error) {
    //     error.name = 'ErrorUpdatePayment';
    //     appLogger.error(
    //       {
    //         error: error.message,
    //         paymentId: ctPayment.id,
    //         transactionId: response.data.id,
    //       },
    //       'Failed to update payment with transaction',
    //     );
    //   }
    //   throw error;
    // }

    return transactionDetails;
  }

  public async handleTransaction(transactionDraft: TransactionDraftDTO): Promise<TransactionResponseDTO> {
    const TRANSACTION_AUTHORIZATION_TYPE: TransactionType = 'Authorization';
    const TRANSACTION_STATE_SUCCESS: TransactionState = 'Success';
    const TRANSACTION_STATE_FAILURE: TransactionState = 'Failure';

    const maxCentAmountIfSuccess = 10000;

    const ctCart = await this.ctCartService.getCart({
      id: transactionDraft.cartId,
    });

    let amountPlanned = transactionDraft.amount;
    if (!amountPlanned) {
      amountPlanned = await this.ctCartService.getPaymentAmount({
        cart: ctCart,
      });
    }

    const isBelowSuccessStateThreshold = amountPlanned.centAmount < maxCentAmountIfSuccess;

    const newlyCreatedPayment = await this.ctPaymentService.createPayment({
      amountPlanned,
      paymentMethodInfo: {
        paymentInterface: transactionDraft.paymentInterface,
      },
    });

    await this.ctCartService.addPayment({
      resource: {
        id: ctCart.id,
        version: ctCart.version,
      },
      paymentId: newlyCreatedPayment.id,
    });

    const transactionState: TransactionState = isBelowSuccessStateThreshold
      ? TRANSACTION_STATE_SUCCESS
      : TRANSACTION_STATE_FAILURE;

    const pspReference = randomUUID().toString();

    await this.ctPaymentService.updatePayment({
      id: newlyCreatedPayment.id,
      pspReference: pspReference,
      transaction: {
        amount: amountPlanned,
        type: TRANSACTION_AUTHORIZATION_TYPE,
        state: transactionState,
        interactionId: pspReference,
      },
    });

    if (isBelowSuccessStateThreshold) {
      return {
        transactionStatus: {
          errors: [],
          state: 'Pending',
        },
      };
    } else {
      return {
        transactionStatus: {
          errors: [
            {
              code: 'PaymentRejected',
              message: `Payment '${newlyCreatedPayment.id}' has been rejected.`,
            },
          ],
          state: 'Failed',
        },
      };
    }
  }

  /**
   * Process a webhook notification from Cybersource
   *
   * @param notification - The webhook notification data from Cybersource
   * @returns Promise with the updated payment object
   */
  public async processWebhookNotification(
    notification: Record<string, unknown>,
  ): Promise<{ paymentId: string; status: string }> {
    try {
      if (!notification.id || !notification.state) {
        throw new Error('Invalid webhook notification data');
      }

      appLogger.info(
        {
          notificationId: notification.id,
          eventType: notification.eventType || 'unknown',
          paymentId: notification.merchantReferenceNumber || 'unknown',
        },
        'Processing webhook notification',
      );

      // Extract the payment ID from the merchantReferenceNumber field
      const paymentId = notification.merchantReferenceNumber as string;
      if (!paymentId) {
        throw new Error('Payment ID not found in webhook notification');
      }

      // Get the payment from commercetools
      const payment = await this.ctPaymentService.getPayment({ id: paymentId });
      if (!payment) {
        throw new Error(`Payment ${paymentId} not found`);
      }

      // Map Cybersource status to commercetools transaction state
      const transactionState = this.convertCybersourceStatusToTransactionState(notification.state as string);

      // Add the transaction to the payment
      await this.ctPaymentService.updatePayment({
        id: paymentId,
        transaction: {
          type: 'Authorization',
          amount: payment.amountPlanned,
          state: transactionState,
          interactionId: notification.id as string,
        },
      });

      appLogger.info(
        {
          paymentId,
          transactionId: notification.id,
          status: transactionState,
        },
        'Webhook notification processed',
      );

      return {
        paymentId,
        status: transactionState,
      };
    } catch (error) {
      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to process webhook notification',
      );
      throw error;
    }
  }

  /**
   * Confirm payment
   *
   * @remarks
   * Implementation to handle payment confirmation after returning from Cybersource
   *
   * @param data - The payment confirmation data
   * @returns Promise with the redirect URL
   */
  public async confirmPayment(data: { paymentReference: string }): Promise<{
    redirectUrl: string;
  }> {
    try {
      // Get the payment from Commercetools
      const payment = await this.ctPaymentService.getPayment({
        id: data.paymentReference,
      });

      // Extract the return URL from the payment custom fields or use a default
      // In a real implementation, you might want to check transaction state and store the returnUrl
      // in a custom field when creating the payment
      const returnUrl = payment.custom?.fields?.returnUrl || '/';

      return { redirectUrl: returnUrl };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to confirm payment');
      throw new Error('Unable to confirm payment with Cybersource');
    }
  }

  handleCybersourceError(error: unknown, reply: FastifyReply) {
    if (
      error instanceof Error &&
      (error.message.includes('required for field') || error.message.includes('is required'))
    ) {
      const fieldName = error.message.match(/field ([a-zA-Z.]+)/)?.[1] || '';

      appLogger.error({ error: error.message, field: fieldName }, 'Payment validation error');

      const errorResponse: ErrorResponseDTO & {
        errors?: Array<{ code: string; message: string; field?: string }>;
      } = {
        error: 'Bad Request',
        message: error.message,
        errors: [
          {
            code: 'RequiredField',
            message: error.message,
            field: fieldName,
          },
        ],
      };

      return reply.status(400).send(errorResponse);
    }

    if (
      error instanceof Error &&
      (error.name === 'ErrorCartAlreadyPaid' ||
        error.name === 'ErrorPaymentAmount' ||
        error.message.includes('cart has already been paid') ||
        error.message.includes('payment amount') ||
        error.message.includes('Payment amount'))
    ) {
      appLogger.error({ error: error.message, errorName: error.name }, 'Cart payment error');

      const errorResponse: ErrorResponseDTO = {
        error: 'Payment Error',
        message: error.message,
      };

      return reply.status(400).send(errorResponse);
    }

    if (
      error instanceof Error &&
      (error.name === 'ErrorSessionNotActive' || error.message.includes('Session not active'))
    ) {
      appLogger.error({ error: error.message }, 'Session not active');

      const errorResponse: ErrorResponseDTO = {
        error: 'Session Not Active',
        message: 'Your session has expired. Please refresh the page and try again.',
      };

      return reply.status(401).send(errorResponse);
    }

    if (error instanceof Error && error.message.includes('was not found')) {
      const cartId = error.message.match(/'([^']+)'/)?.[1] || '';

      appLogger.error({ error: error.message, cartId }, 'Cart not found error');

      const errorResponse: ErrorResponseDTO = {
        error: 'Not Found',
        message: `Cart with ID '${cartId}' not found. Please make sure the cart exists.`,
      };

      return reply.status(404).send(errorResponse);
    }

    if (error instanceof Error && error.message.includes('concurrent modification')) {
      appLogger.error({ error: error.message }, 'Concurrent modification error');

      const errorResponse: ErrorResponseDTO = {
        error: 'Conflict',
        message: 'The resource was modified by another process. Please try again.',
      };

      return reply.status(409).send(errorResponse);
    }

    if (error instanceof Error && error.name === 'ErrorCybersource') {
      appLogger.error({ error: error.message }, 'Cybersource API error');

      const errorResponse: ErrorResponseDTO = {
        error: 'Payment Processing Error',
        message: 'An error occurred while processing your payment with Cybersource.',
      };

      return reply.status(502).send(errorResponse);
    }

    if (error instanceof Error && (error.name === 'ErrorAddPayment' || error.name === 'ErrorUpdatePayment')) {
      appLogger.error({ error: error.message, errorName: error.name }, 'CommerceTools operation error');

      let statusCode = 500;
      let errorMessage = 'An error occurred while processing your payment.';

      if (error.message.includes('concurrent modification')) {
        statusCode = 409;
        errorMessage = 'The cart was modified by another process. Please try again.';
      }

      const errorResponse: ErrorResponseDTO = {
        error: 'Payment Processing Error',
        message: errorMessage,
      };

      return reply.status(statusCode).send(errorResponse);
    }

    appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to process payment');
    const errorResponse: ErrorResponseDTO = {
      error: 'Internal Server Error',
      message: 'Failed to process payment',
    };
    return reply.status(500).send(errorResponse);
  }

  async getCart(cartId: string): Promise<Cart> {
    return await this.ctCartService.getCart({
      id: cartId,
    });
  }

  private async getPaymentDetailsFromCybersource(token: string): Promise<PaymentResponseDTO> {
    const [, payloadBase64] = token.split('.');
    const payload = JSON.parse(atob(payloadBase64));

    const response = await this.cybersourceClient.get<CybersourceTransactionDTO>(`/up/v1/payment-details/${token}`);
    return response.data;
  }

  private convertCybersourceStatusToOutcome(status?: string): PaymentModificationStatus {
    switch (status?.toLowerCase()) {
      case 'authorized':
      case 'approved':
        return PaymentModificationStatus.APPROVED;
      case 'rejected':
        return PaymentModificationStatus.REJECTED;
      case 'pending':
        return PaymentModificationStatus.RECEIVED;
      default:
        return PaymentModificationStatus.REJECTED;
    }
  }

  /**
   * Convert Cybersource status to CT transaction state
   */
  private convertCybersourceStatusToTransactionState(status?: string): 'Initial' | 'Pending' | 'Success' | 'Failure' {
    switch (status?.toLowerCase()) {
      case 'authorized':
      case 'authorized_pending_review':
      case 'authorized_risk_declined':
        return 'Success';
      case 'declined':
      case 'invalid_request':
        return 'Failure';
      case 'pending_authentication':
      case 'pending_review':
      case 'authorized_pending_settlement':
        return 'Pending';
      default:
        return 'Initial';
    }
  }

  private getAllowedCardNetworks(): string[] {
    const config = getConfig();
    const allowedNetworksEnv = config.allowedCardNetworks || 'VISA,MASTERCARD,AMEX';
    return allowedNetworksEnv.split(',').map((network: string) => network.trim());
  }

  private getAllowedPaymentTypes(): string[] {
    const config = getConfig();
    const allowedPaymentTypesEnv = config.allowedPaymentTypes || 'PANENTRY,CLICKTOPAY,GOOGLEPAY,APPLEPAY';
    return allowedPaymentTypesEnv.split(',').map((type: string) => type.trim());
  }
}
