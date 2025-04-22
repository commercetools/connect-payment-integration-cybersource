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
  CybersourcePaymentRequest,
  CybersourcePaymentResponse,
  PaymentResponseDTO,
} from '../dtos/cybersource/cybersource-payment.dto';

import { AbstractPaymentService } from './abstract-payment.service';
import { getConfig } from '../config/config';
import { appLogger, paymentSDK } from '../payment-sdk';
import { randomUUID } from 'crypto';
import { TransactionDraftDTO, TransactionResponseDTO } from '../dtos/operations/transaction.dto';
import { CybersourceClient } from '../config/cybersource.client';
import { ExtendedPayment } from '../dtos/operations/payment-types.dto';
import { getCartIdFromContext, getPaymentInterfaceFromContext } from '../libs/fastify/context/context';

export type CybersourcePaymentServiceOptions = {
  ctCartService: CommercetoolsCartService;
  ctPaymentService: CommercetoolsPaymentService;
  cybersourceClient?: CybersourceClient;
};

export class CybersourcePaymentService extends AbstractPaymentService {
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

  /**
   * Get configurations
   *
   * @remarks
   * Implementation to provide mocking configuration information
   *
   * @returns Promise with mocking object containing configuration information
   */
  public async config(): Promise<ConfigResponse> {
    const config = getConfig();
    return {
      clientKey: config.cybersourceSecretKey,
      environment: config.cyberSourceEnvironment,
    };
  }

  async getUnifiedCheckoutCaptureContext(request: CaptureContextAmountDetailsSchemaType): Promise<string> {
    try {
      const targetOrigin = getConfig().cybersourceTargetOrigin as string;
      const captureContextRequest: CybersourceCaptureContext = {
        clientVersion: '0.23',
        targetOrigins: [targetOrigin], //TODO:: Make this dynamic or insert into config
        allowedCardNetworks: ['VISA', 'MASTERCARD', 'AMEX'],
        allowedPaymentTypes: ['PANENTRY', 'CLICKTOPAY', 'GOOGLEPAY', 'APPLEPAY'],
        country: request.country || 'US',
        locale: 'en_US',
        captureMandate: {
          billingType: 'FULL',
          requestEmail: true,
          requestPhone: true,
          requestShipping: true,
          showAcceptedNetworkIcons: true,
        },
        orderInformation: {
          amountDetails: {
            totalAmount: request.totalAmount,
            currency: request.currency,
          },
        },
      };

      console.log('captureContextRequest', captureContextRequest);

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

  /**
   * Get payment options from Cybersource
   *
   * @returns Promise with payment options data
   */
  async getCaptureContext(): Promise<string> {
    const captureContextRequest: CybersourceCaptureContext = {
      clientVersion: 'v2',
      targetOrigins: ['http://localhost:3000'],
      allowedCardNetworks: [
        'VISA',
        'MASTERCARD',
        'AMEX',
        'CARTESBANCAIRES',
        'CARNET',
        'CUP',
        'DINERSCLUB',
        'DISCOVER',
        'EFTPOS',
        'ELO',
        'JCB',
        'JCREW',
        'MADA',
        'MAESTRO',
        'MEEZA',
      ],
      allowedPaymentTypes: ['GOOGLEPAY'],
      country: 'US',
      locale: 'en_US',
      captureMandate: {
        billingType: 'FULL',
        requestEmail: true,
        requestPhone: true,
        requestShipping: true,
        showAcceptedNetworkIcons: true,
      },
      orderInformation: {
        amountDetails: {
          totalAmount: '1.00',
          currency: 'USD',
        },
      },
    };

    try {
      const response = await this.cybersourceClient.post<string>('/microform/v2/sessions', captureContextRequest);
      return response.data;
    } catch (error) {
      appLogger.error(
        { message: error instanceof Error ? error.message : 'Unknown error', error },
        'Capture Context Error',
      );
      throw error;
    }
  }

  /**
   * Get status
   *
   * @remarks
   * Implementation to provide status of external systems and configuration validation
   *
   * @returns Promise with status data containing a list of status from different external systems
   */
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

  /**
   * Get supported payment components
   *
   * @remarks
   * Implementation to fetch the payment components supported by the Cybersource processor
   *
   * @returns Promise with an array of supported payment components
   */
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

  /**
   * Capture payment
   *
   * @remarks
   * Implementation to capture a previously authorized payment in Cybersource
   *
   * @param request - contains the amount and Payment defined in composable commerce
   * @returns Promise with operation status and PSP reference
   */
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

  /**
   * Cancel payment
   *
   * @remarks
   * Implementation to cancel a payment in Cybersource
   *
   * @param request - contains Payment defined in composable commerce
   * @returns Promise with operation status and PSP reference
   */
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

  /**
   * Refund payment
   *
   * @remarks
   * Implementation to refund a payment in Cybersource
   *
   * @param request - contains amount and Payment defined in composable commerce
   * @returns Promise with operation status and PSP reference
   */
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

  /**
   * Create payment
   *
   * @remarks
   * Implementation to create a payment in Cybersource
   *
   * @param payment - The payment request details
   * @returns Promise with payment response data containing the payment status and reference
   */
  public async createPayment(payment: CybersourcePaymentRequest): Promise<{
    paymentReference: string;
    transactionId: string;
    status: string;
  }> {
    try {
      // Get cart using the client reference code (cart ID)
      const ctCart = await this.ctCartService.getCart({
        id: payment.clientReferenceInformation.code,
      });

      const amountPlanned = await this.ctCartService.getPaymentAmount({
        cart: ctCart,
      });

      const ctPayment = await this.ctPaymentService.createPayment({
        amountPlanned,
        paymentMethodInfo: {
          paymentInterface: 'cybersource',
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

      // Prepare the payment request for Cybersource using cart data
      const paymentRequest = {
        clientReferenceInformation: {
          code: ctPayment.id,
        },
        processingInformation: {
          capture: true, // Just authorize, don't capture immediately
        },
        paymentInformation: {
          card: {
            number: payment.paymentInformation.card.number, // This is the token
            expirationMonth: '12', // These are not needed for token
            expirationYear: '2099', // These are not needed for token
          },
        },
        orderInformation: {
          amountDetails: {
            totalAmount: (amountPlanned.centAmount / Math.pow(10, amountPlanned.fractionDigits)).toFixed(
              amountPlanned.fractionDigits,
            ),
            currency: amountPlanned.currencyCode,
          },
          billTo: {
            firstName: ctCart.shippingAddress?.firstName || 'Not',
            lastName: ctCart.shippingAddress?.lastName || 'Provided',
            address1: ctCart.shippingAddress?.streetName || 'Not Provided',
            locality: ctCart.shippingAddress?.city || 'Not Provided',
            administrativeArea: ctCart.shippingAddress?.state || 'NA',
            postalCode: ctCart.shippingAddress?.postalCode || '00000',
            country: ctCart.shippingAddress?.country || ctCart.country || 'US',
            email: 'not.provided@example.com',
            phoneNumber: '0000000000',
          },
        },
      };

      // Call Cybersource API to process the payment
      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
        '/pts/v2/payments',
        paymentRequest,
      );

      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment created successfully',
      );

      await this.ctPaymentService.updatePayment({
        id: ctPayment.id,
        pspReference: response.data.id,
        transaction: {
          type: 'Authorization',
          amount: amountPlanned,
          interactionId: response.data.id,
          state: this.convertCybersourceStatusToTransactionState(response.data.status),
        },
      });

      return {
        paymentReference: ctPayment.id,
        transactionId: response.data.id,
        status: response.data.status,
      };
    } catch (error: unknown) {
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to create payment');
      throw new Error('Unable to create payment with Cybersource');
    }
  }

  public async handleTransaction(transactionDraft: TransactionDraftDTO): Promise<TransactionResponseDTO> {
    const TRANSACTION_AUTHORIZATION_TYPE: TransactionType = 'Authorization';
    const TRANSACTION_STATE_SUCCESS: TransactionState = 'Success';
    const TRANSACTION_STATE_FAILURE: TransactionState = 'Failure';

    const maxCentAmountIfSuccess = 10000;

    const ctCart = await this.ctCartService.getCart({ id: transactionDraft.cartId });

    let amountPlanned = transactionDraft.amount;
    if (!amountPlanned) {
      amountPlanned = await this.ctCartService.getPaymentAmount({ cart: ctCart });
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
   * Process a payment with Cybersource
   * It supports various payment features including E-commerce, Card Present, Echeck, e-Wallets, etc.
   *
   * @param request - The payment request containing card details, amount, and billing information
   * @returns Promise with the payment response from Cybersource
   */
  public async processPayment(request: CybersourcePaymentRequest): Promise<CybersourcePaymentResponse> {
    try {
      // Validate required fields
      if (!request.clientReferenceInformation || !request.clientReferenceInformation.code) {
        throw new Error('A value is required for field clientReferenceInformation.code');
      }

      if (!request.paymentInformation || !request.paymentInformation.card) {
        throw new Error('Payment information with card details is required');
      }

      if (!request.orderInformation || !request.orderInformation.amountDetails || !request.orderInformation.billTo) {
        throw new Error('Order information with amount and billing details is required');
      }

      // Log that we're processing the payment (but don't log sensitive card details)
      appLogger.info(
        {
          clientReference: request.clientReferenceInformation.code,
          cardLastFour: request.paymentInformation.card.number.slice(-4),
        },
        'Processing payment',
      );

      // Create a sanitized version of the request to log
      const sanitizedRequest = {
        ...request,
        paymentInformation: {
          card: {
            number: '************' + request.paymentInformation.card.number.slice(-4),
            expirationMonth: request.paymentInformation.card.expirationMonth,
            expirationYear: request.paymentInformation.card.expirationYear,
            securityCode: request.paymentInformation.card.securityCode ? '***' : undefined,
          },
        },
      };

      appLogger.info({ request: sanitizedRequest }, 'Payment request details');

      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>('/pts/v2/payments', request);

      // Log the response for debugging
      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Payment processed successfully',
      );

      return response.data;
    } catch (error: unknown) {
      // If the error is from our validation
      if (
        error instanceof Error &&
        (error.message.includes('required for field') || error.message.includes('is required'))
      ) {
        appLogger.error({ error: error.message }, 'Payment validation failed');
        throw error;
      }

      // If it's some other error
      appLogger.error({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Failed to process payment');
      throw new Error('Unable to process payment with Cybersource');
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
      // Validate the notification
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
   * Create session
   *
   * @remarks
   * Implementation to create a session in commercetools and prepare for Cybersource payment
   *
   * @param data - The session request data
   * @returns Promise with session data and payment reference
   */
  public async createSession(data: { returnUrl?: string }): Promise<{
    sessionData: {
      id: string;
      context: string;
    };
    paymentReference: string;
  }> {
    try {
      // Try to get cart ID from context - if this fails, the session is not active
      let cartId;
      try {
        cartId = getCartIdFromContext();
        if (!cartId) {
          appLogger.error({ returnUrl: data.returnUrl }, 'Cart ID not found in context');
          const sessionError = new Error('Session not active or missing cart ID');
          sessionError.name = 'ErrorSessionNotActive';
          throw sessionError;
        }

        appLogger.info({ cartId, returnUrl: data.returnUrl }, 'Creating session with cart ID');
      } catch (error) {
        appLogger.error(
          { error: error instanceof Error ? error.message : 'Unknown error' },
          'Failed to get cart ID from context',
        );
        const sessionError = new Error('Session not active or missing cart ID');
        sessionError.name = 'ErrorSessionNotActive';
        throw sessionError;
      }

      // Get the cart from commercetools
      try {
        const ctCart = await this.ctCartService.getCart({
          id: cartId,
        });

        // Calculate the payment amount from the cart
        const amountPlanned = await this.ctCartService.getPaymentAmount({
          cart: ctCart,
        });

        // Create a payment in commercetools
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

        // Add payment to the cart
        await this.ctCartService.addPayment({
          resource: {
            id: ctCart.id,
            version: ctCart.version,
          },
          paymentId: ctPayment.id,
        });

        // Store the return URL in the payment's custom fields if provided
        if (data.returnUrl) {
          await this.ctPaymentService.updatePayment({
            id: ctPayment.id,
            customFields: {
              typeKey: 'cybersource-payment',
              fields: {
                returnUrl: data.returnUrl,
              },
            },
          });
        }

        // Generate a session ID for Cybersource
        const sessionId = randomUUID().toString();

        // Return the session data and payment reference
        return {
          sessionData: {
            id: sessionId,
            context: JSON.stringify({
              paymentId: ctPayment.id,
              returnUrl: data.returnUrl,
              cartId: cartId,
            }),
          },
          paymentReference: ctPayment.id,
        };
      } catch (error) {
        if (error instanceof Error && error.message.includes('was not found')) {
          appLogger.error({ cartId, error: error.message }, 'Cart not found in commercetools');
          const notFoundError = new Error(
            `Cart with ID '${cartId}' not found. Please make sure the cart exists in commercetools.`,
          );
          notFoundError.name = 'ErrorCartNotFound';
          throw notFoundError;
        }
        throw error;
      }
    } catch (error: unknown) {
      // If it's already a session error, just rethrow it
      if (error instanceof Error && (error.name === 'ErrorSessionNotActive' || error.name === 'ErrorCartNotFound')) {
        throw error;
      }

      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to create payment session',
      );
      throw new Error('Unable to create payment session with Cybersource');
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
  public async confirmPayment(data: { paymentReference: string }): Promise<{ redirectUrl: string }> {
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

  /**
   * Process a digital wallet payment (Apple Pay/Google Pay)
   *
   * @param paymentData - The payment data from the digital wallet
   * @returns Promise with the payment response
   */
  public async processDigitalWalletPayment(paymentData: {
    walletType: 'apple-pay' | 'google-pay';
    tokenData: string;
    orderInformation: {
      amountDetails: {
        totalAmount: string;
        currency: string;
      };
      billTo: {
        firstName: string;
        lastName: string;
        address1: string;
        locality: string;
        administrativeArea: string;
        postalCode: string;
        country: string;
        email: string;
        phoneNumber: string;
      };
    };
    clientReferenceInformation: {
      code: string;
    };
  }): Promise<CybersourcePaymentResponse> {
    try {
      // Validate required fields
      if (!paymentData.clientReferenceInformation || !paymentData.clientReferenceInformation.code) {
        throw new Error('A value is required for field clientReferenceInformation.code');
      }

      if (!paymentData.tokenData) {
        throw new Error('Token data is required for digital wallet payment');
      }

      if (
        !paymentData.orderInformation ||
        !paymentData.orderInformation.amountDetails ||
        !paymentData.orderInformation.billTo
      ) {
        throw new Error('Order information with amount and billing details is required');
      }

      // Log the payment attempt (with sensitive data masked)
      appLogger.info(
        {
          walletType: paymentData.walletType,
          clientReference: paymentData.clientReferenceInformation.code,
          tokenPresent: !!paymentData.tokenData,
          amount: paymentData.orderInformation.amountDetails.totalAmount,
          currency: paymentData.orderInformation.amountDetails.currency,
        },
        'Processing digital wallet payment',
      );

      // Create the appropriate request based on wallet type
      let paymentRequest;

      if (paymentData.walletType === 'apple-pay') {
        paymentRequest = {
          clientReferenceInformation: paymentData.clientReferenceInformation,
          processingInformation: {
            paymentSolution: 'apple-pay',
          },
          paymentInformation: {
            tokenizedCard: {
              transactionType: 'applepay',
              token: paymentData.tokenData,
            },
          },
          orderInformation: paymentData.orderInformation,
        };
      } else {
        // Google Pay
        paymentRequest = {
          clientReferenceInformation: paymentData.clientReferenceInformation,
          processingInformation: {
            paymentSolution: 'google-pay',
          },
          paymentInformation: {
            tokenizedCard: {
              transactionType: 'googlepay',
              token: paymentData.tokenData,
            },
          },
          orderInformation: paymentData.orderInformation,
        };
      }

      // Process the payment with Cybersource
      const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
        '/pts/v2/payments',
        paymentRequest,
      );

      // Log the response for debugging
      appLogger.info(
        {
          paymentId: response.data.id,
          status: response.data.status,
          reasonCode: response.data.processingInformation?.reasonCode,
        },
        'Digital wallet payment processed',
      );

      return response.data;
    } catch (error: unknown) {
      // If the error is from our validation
      if (
        error instanceof Error &&
        (error.message.includes('required for field') || error.message.includes('is required'))
      ) {
        appLogger.error({ error: error.message }, 'Digital wallet payment validation failed');
        throw error;
      }

      // If it's some other error
      appLogger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to process digital wallet payment',
      );
      throw new Error(`Unable to process ${paymentData.walletType} payment with Cybersource`);
    }
  }

  async getCart(cartId: string): Promise<Cart> {
    const cart = await this.ctCartService.getCart({
      id: cartId,
    });
    return cart;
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

  private convertPaymentResultCode(): string {
    // switch (resultCode) {
    //   case PaymentOutcome.AUTHORIZED:
    //     return 'Success';
    //   case PaymentOutcome.REJECTED:
    //     return 'Failure';
    //   default:
    //     return 'Initial';
    // }
    return 'Initial';
  }

  //TODO:: Add real types
  private validatePaymentMethod(): void {
    // const { paymentMethod } = request.data;
    //
    // if (paymentMethod.type === PaymentMethodType.PURCHASE_ORDER && !paymentMethod.poNumber) {
    //   throw new ErrorRequiredField('poNumber');
    // }
  }
}
