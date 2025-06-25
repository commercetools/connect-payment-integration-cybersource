import {
  type Cart,
  type CommercetoolsCartService,
  type CommercetoolsPaymentService,
  healthCheckCommercetoolsPermissions,
  type Payment,
  statusHandler,
  type TransactionState,
  type TransactionType,
} from '@commercetools/connect-payments-sdk';
import type {
  CancelPaymentRequest,
  CapturePaymentRequest,
  ConfigResponse,
  ModifyPayment,
  PaymentProviderModificationResponse,
  RefundPaymentRequest,
  StatusResponse,
} from './types/operation.type';

import type { SupportedPaymentComponentsSchemaDTO } from '../dtos/operations/payment-componets.dto';
import { type PaymentIntentResponseSchemaDTO, PaymentModificationStatus } from '../dtos/operations/payment-intents.dto';
import packageJSON from '../../package.json';
import type {
  CaptureContextAmountDetailsSchemaType,
  CybersourceCaptureContext,
  CybersourcePaymentResponse,
  CybersourcePaymentStatus,
  CybersourceTransactionDTO,
  CybersourceTransactionResponseDTO,
  ErrorResponseDTO,
  PaymentResponseDTO,
} from '../dtos/cybersource/cybersource-payment.dto';

import AbstractPaymentService from './abstract-payment.service';
import { getConfig } from '../config/config';
import { appLogger, paymentSDK } from '../payment-sdk';
import { randomUUID } from 'node:crypto';
import type { TransactionDraftDTO, TransactionResponseDTO } from '../dtos/operations/transaction.dto';
import { CybersourceClient } from '../config/cybersource.client';

import { getCartIdFromContext, getPaymentInterfaceFromContext } from '../libs/fastify/context/context';
import type { FastifyReply } from 'fastify';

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
   * Get transaction details from Cybersource
   *
   * @param id - The transaction ID to retrieve
   * @returns Promise with the detailed transaction response
   */
  public async getCybersourceTransaction(id: string): Promise<CybersourceTransactionResponseDTO> {
    try {
      if (!id) {
        throw new Error('Transaction ID is required');
      }

      const path = `/tss/v2/transactions/${id}`;

      appLogger.info({ transactionId: id, path }, 'Fetching transaction details from Cybersource');

      const response = await this.cybersourceClient.get<CybersourceTransactionResponseDTO>(path);

      appLogger.info(
        {
          transactionId: id,
          statusCode: response.statusCode,
        },
        'Retrieved transaction details successfully',
      );

      return response.data;
    } catch (error: unknown) {
      appLogger.error(
        {
          transactionId: id,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        'Failed to fetch transaction details',
      );

      throw error;
    }
  }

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

      appLogger.info(
        {
          statusCode: response.statusCode,
          headers: response.headers,
          data: response.data,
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

  async actionGetCheckoutCaptureContext(request: CaptureContextAmountDetailsSchemaType): Promise<string> {
    try {
      const targetOrigin = getConfig().cybersourceTargetOrigin as string;
      const captureContextRequest: CybersourceCaptureContext = {
        clientVersion: 'v2',
        targetOrigins: [`https://${targetOrigin}`],
        allowedCardNetworks: this.getAllowedCardNetworks(),
        allowedPaymentTypes: ['CARD'],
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

      const response = await this.cybersourceClient.post<string>('/microform/v2/sessions', captureContextRequest);

      appLogger.info(
        {
          statusCode: response.statusCode,
          headers: response.headers,
          data: response.data,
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
        axios: packageJSON.dependencies.axios,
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
      const payment = request.payment;

      const captureRequest = {
        clientReferenceInformation: {
          code: payment.id,
        },
        orderInformation: {
          amountDetails: {
            totalAmount: (request.amount.centAmount / 100).toFixed(2),
            currency: request.amount.currencyCode,
          },
        },
        processingInformation: {
          captureOptions: {
            captureSequenceNumber: 1,
            totalCaptureCount: 1,
          },
        },
      };

      const interactionId = payment.transactions.find(
        (transaction) => transaction.type === 'Authorization',
      )?.interactionId;

      appLogger.info(
        {
          paymentId: payment.id,
          captureRequest,
          interfaceId: request.merchantReference,
        },
        'Capturing payment',
      );

      const url = `/pts/v2/payments/${interactionId}/captures`;

      appLogger.info(
        {
          url,
          captureRequest,
        },
        'Sending capture request to Cybersource',
      );

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(url, captureRequest);

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment captured successfully',
      );

      const paymentStatus = this.convertCaptureStatusToTransactionState(response.data.status);

      await this.ctPaymentService.updatePayment({
        id: payment.id,
        pspReference: response.data.id,
        transaction: {
          type: 'Charge',
          amount: {
            currencyCode: request.amount.currencyCode,
            centAmount: request.amount.centAmount,
          },
          state: paymentStatus,
          interactionId: interactionId,
        },
      });

      return {
        outcome: this.convertCybersourceStatusToOutcome(response.data.status),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to capture payment');
      throw new Error('Unable to capture payment with Cybersource');
    }
  }

  public async cancelPayment(request: CancelPaymentRequest): Promise<PaymentProviderModificationResponse> {
    try {
      const payment = request.payment;
      const voidRequest = {
        clientReferenceInformation: {
          code: 'test_void',
        },
        orderInformation: {
          amountDetails: {
            totalAmount: (payment.amountPlanned.centAmount / 100).toFixed(2),
            currency: payment.amountPlanned.currencyCode,
          },
        },
      };

      const url = `/pts/v2/payments/${payment.interfaceId}/voids`;

      appLogger.info(
        {
          url,
          voidRequest,
        },
        'Sending void request to Cybersource',
      );

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(url);

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment cancelled successfully',
      );

      const paymentStatus = this.convertReversalStatusToTransactionState(
        response.data.status,
        response.data.processingInformation?.reasonCode,
      );

      await this.ctPaymentService.updatePayment({
        id: payment.id,
        pspReference: response.data.id,
        transaction: {
          type: 'Void',
          amount: payment.amountPlanned,
          state: paymentStatus,
          interactionId: response.data.id,
        },
      });

      return {
        outcome: this.convertCybersourceStatusToOutcome(
          response.data.status,
          response.data.processingInformation?.reasonCode,
        ),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to cancel payment');
      throw new Error('Unable to cancel payment with Cybersource');
    }
  }

  public async refundPayment(request: RefundPaymentRequest): Promise<PaymentProviderModificationResponse> {
    try {
      const payment = request.payment;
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

      const url = `/pts/v2/payments/${payment.interfaceId}/refunds`;

      appLogger.info(
        {
          url,
          refundRequest,
        },
        'Sending refund request to Cybersource',
      );

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(url, refundRequest);

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment refunded successfully',
      );

      const paymentStatus = this.convertRefundStatusToTransactionState(
        response.data.status,
        response.data.processingInformation?.reasonCode,
      );

      await this.ctPaymentService.updatePayment({
        id: payment.id,
        pspReference: response.data.id,
        transaction: {
          type: 'Refund',
          amount: {
            currencyCode: request.amount.currencyCode,
            centAmount: request.amount.centAmount,
          },
          state: paymentStatus,
          interactionId: response.data.id,
        },
      });

      return {
        outcome: this.convertCybersourceStatusToOutcome(
          response.data.status,
          response.data.processingInformation?.reasonCode,
        ),
        pspReference: response.data.id,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to refund payment');
      throw new Error('Unable to refund payment with Cybersource');
    }
  }

  verifyCybersourceToken(transientToken: string): CybersourceTransactionDTO {
    if (!transientToken) {
      const error = new Error('Transient token is required');
      error.name = 'ErrorInvalidTransientToken';
      throw error;
    }

    const [, payloadBase64] = transientToken.split('.');
    const payload = JSON.parse(atob(payloadBase64));

    return payload;
  }

  async authorizeCybersourcePayment(transientTokenJwt: string): Promise<CybersourceTransactionDTO> {
    const body = {
      clientReferenceInformation: {
        code: 'TC50171_3',
      },
      orderInformation: {
        amountDetails: {
          totalAmount: '102.21',
          currency: 'USD',
        },
        billTo: {
          firstName: 'RTS',
          lastName: 'VDP',
          address1: '201 S. Division St.',
          locality: 'Ann Arbor',
          administrativeArea: 'MI',
          postalCode: '48104-2201',
          country: 'US',
          district: 'MI',
          buildingNumber: '123',
          email: 'test@cybs.com',
          phoneNumber: '999999999',
        },
      },
      tokenInformation: {
        transientTokenJwt,
      },
    };

    const response = await this.cybersourceClient.post<CybersourcePaymentResponse>('/pts/v2/payments', body);

    return response.data;
  }

  async createCommercetoolsPayment(transientToken: string): Promise<Payment> {
    try {
      const cybersourceTransaction = this.verifyCybersourceToken(transientToken);
      const cartId = getCartIdFromContext();

      if (!cartId) {
        const error = new Error('Session not active or missing cart ID');
        error.name = 'ErrorSessionNotActive';
        throw error;
      }

      const transaction = await this.authorizeCybersourcePayment(transientToken);

      const ctCart = await this.ctCartService.getCart({
        id: cartId,
      });

      const state = this.convertCybersourceStatusToTransactionState(transaction.status);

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
        transactions: [
          {
            type: 'Authorization',
            amount: amountPlanned,
            state: state,
            interactionId: transaction.id,
          },
        ],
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
    }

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

      const paymentId = notification.merchantReferenceNumber as string;
      if (!paymentId) {
        throw new Error('Payment ID not found in webhook notification');
      }

      const payment = await this.ctPaymentService.getPayment({ id: paymentId });
      if (!payment) {
        throw new Error(`Payment ${paymentId} not found`);
      }

      const transactionState = this.convertCybersourceStatusToTransactionState(
        notification.status as CybersourcePaymentStatus,
      );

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

  public async modifyPayment(opts: ModifyPayment): Promise<PaymentIntentResponseSchemaDTO> {
    const action = opts.data.actions[0];

    appLogger.info(
      {
        paymentId: opts.paymentId,
        action: action.action,
      },
      'Processing payment modification request',
    );

    const payment = await this.ctPaymentService.getPayment({
      id: opts.paymentId,
    });

    appLogger.info(
      {
        payment,
      },
      'Retrieved payment details for modification',
    );

    if (!payment) {
      throw new Error(`Payment with ID ${opts.paymentId} not found`);
    }

    let response: PaymentProviderModificationResponse;

    switch (action.action) {
      case 'cancelPayment':
        response = await this.cancelPayment({
          payment,
          merchantReference: action.merchantReference || payment.interfaceId,
        });
        break;
      case 'capturePayment':
        response = await this.capturePayment({
          amount: action.amount,
          payment,
          merchantReference: action.merchantReference,
        });
        break;
      case 'refundPayment':
        response = await this.refundPayment({
          amount: action.amount,
          payment,
          merchantReference: action.merchantReference,
        });
    }

    return {
      outcome: response.outcome,
    };
  }

  private async getPaymentDetailsFromCybersource(token: string): Promise<PaymentResponseDTO> {
    const [, payloadBase64] = token.split('.');
    const payload = JSON.parse(atob(payloadBase64));

    const response = await this.cybersourceClient.get<CybersourceTransactionDTO>(`/up/v1/payment-details/${token}`);
    return response.data;
  }

  private convertCybersourceStatusToOutcome(status?: string, reason?: string): PaymentModificationStatus {
    const s = status ? status.toUpperCase() : '';
    const r = reason ? reason.toUpperCase() : '';
    // Success/approved states
    if (
      ['AUTHORIZED', 'APPROVED', 'PARTIAL_AUTHORIZED', 'AUTHORIZED_PENDING_REVIEW', 'PENDING_AUTHENTICATION'].includes(
        s,
      )
    ) {
      return PaymentModificationStatus.APPROVED;
    }
    // Pending states
    if (['PENDING_AUTHENTICATION', 'AUTHORIZED_PENDING_REVIEW'].includes(s)) {
      return PaymentModificationStatus.RECEIVED;
    }
    // Declined/failure states
    if (['DECLINED', 'AUTHORIZED_RISK_DECLINED', 'INVALID_REQUEST', 'SERVER_ERROR', 'REJECTED'].includes(s)) {
      return PaymentModificationStatus.REJECTED;
    }
    // Fallback
    return PaymentModificationStatus.REJECTED;
  }

  private convertCybersourceStatusToTransactionState(status?: CybersourcePaymentStatus): TransactionState {
    switch (status?.toUpperCase()) {
      case 'AUTHORIZED':
      case 'PARTIAL_AUTHORIZED':
      case 'AUTHORIZED_PENDING_REVIEW':
      case 'PENDING_AUTHENTICATION':
        return 'Pending';
      case 'DECLINED':
      case 'AUTHORIZED_RISK_DECLINED':
      case 'INVALID_REQUEST':
      case 'SERVER_ERROR':
        return 'Failure';
      default:
        return 'Initial';
    }
  }

  /**
   * Converts CyberSource Payment API status/reason to TransactionState
   */
  private convertPaymentStatusToTransactionState(status: string, reason?: string): TransactionState {
    const s = status?.toUpperCase();
    const r = reason?.toUpperCase();
    if (['AUTHORIZED', 'PARTIAL_AUTHORIZED', 'AUTHORIZED_PENDING_REVIEW', 'PENDING_AUTHENTICATION'].includes(s)) {
      return 'Pending';
    }
    if (['DECLINED', 'AUTHORIZED_RISK_DECLINED', 'INVALID_REQUEST', 'SERVER_ERROR'].includes(s)) {
      return 'Failure';
    }
    if (s === 'AUTHORIZED' && (!r || r === 'N/A')) {
      return 'Success';
    }
    return 'Initial';
  }

  /**
   * Converts CyberSource Capture API status/reason to TransactionState
   */
  private convertCaptureStatusToTransactionState(status: string, reason?: string): TransactionState {
    const s = status?.toUpperCase();
    if (s === 'PENDING') return 'Pending';
    if (s === 'INVALID_REQUEST' || s === 'SERVER_ERROR') return 'Failure';
    return 'Initial';
  }

  /**
   * Converts CyberSource Reversal API status/reason to TransactionState
   */
  private convertReversalStatusToTransactionState(status: string, reason?: string): TransactionState {
    const s = status?.toUpperCase();
    if (s === 'REVERSED') return 'Success';
    if (s === 'SERVER_ERROR' || s === 'INVALID_REQUEST') return 'Failure';
    return 'Initial';
  }

  /**
   * Converts CyberSource Refund API status/reason to TransactionState
   */
  private convertRefundStatusToTransactionState(status: string, reason?: string): TransactionState {
    const s = status?.toUpperCase();
    if (s === 'PENDING') return 'Pending';
    if (s === 'INVALID_REQUEST' || s === 'SERVER_ERROR') return 'Failure';
    return 'Initial';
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
