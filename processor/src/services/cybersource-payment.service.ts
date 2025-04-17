import {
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

import { AbstractPaymentService } from './abstract-payment.service';
import { getConfig } from '../config/config';
import { appLogger, paymentSDK } from '../payment-sdk';
import { randomUUID } from 'crypto';
import { TransactionDraftDTO, TransactionResponseDTO } from '../dtos/operations/transaction.dto';
import { PaymentResponseDTO } from '../dtos/cybersource/cybersource-payment.dto';
import { CybersourceClient } from '../config/cybersource.client';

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
        merchantId: getConfig().cybersourceMerchantId || '',
        sharedSecret: getConfig().cybersourceSharedSecret || '',
        environment: getConfig().cyberSourceEnvironment || 'test',
      });
  }

   /**
   * Get payment options from Cybersource
   *
   * @returns Promise with payment options data
   */
   public async health(): Promise<PaymentResponseDTO> {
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
          // Validate Cybersource configuration
          const { cybersourceMerchantId, cybersourceSharedSecret, cyberSourceEnvironment } = config;
          const hasRequiredConfig =
            Boolean(cybersourceMerchantId) && Boolean(cybersourceSharedSecret) && Boolean(cyberSourceEnvironment);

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
                      !cybersourceSharedSecret && 'CYBERSOURCE_SHARED_SECRET',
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
   * Implementation to provide the mocking payment components supported by the processor.
   *
   * @returns Promise with mocking data containing a list of supported payment components
   */
  public async getSupportedPaymentComponents(): Promise<SupportedPaymentComponentsSchemaDTO> {
    return {
      dropins: [],
      components: [],
    };
  }

  /**
   * Capture payment
   *
   * @remarks
   * Implementation to provide the mocking data for payment capture in external PSPs
   *
   * @param request - contains the amount and {@link https://docs.commercetools.com/api/projects/payments | Payment } defined in composable commerce
   * @returns Promise with mocking data containing operation status and PSP reference
   */
  public async capturePayment(request: CapturePaymentRequest): Promise<PaymentProviderModificationResponse> {
    return { outcome: PaymentModificationStatus.APPROVED, pspReference: request.payment.interfaceId as string };
  }

  /**
   * Cancel payment
   *
   * @remarks
   * Implementation to provide the mocking data for payment cancel in external PSPs
   *
   * @param request - contains {@link https://docs.commercetools.com/api/projects/payments | Payment } defined in composable commerce
   * @returns Promise with mocking data containing operation status and PSP reference
   */
  public async cancelPayment(request: CancelPaymentRequest): Promise<PaymentProviderModificationResponse> {
    return { outcome: PaymentModificationStatus.APPROVED, pspReference: request.payment.interfaceId as string };
  }

  /**
   * Refund payment
   *
   * @remarks
   * Implementation to provide the mocking data for payment refund in external PSPs
   *
   * @param request - contains amount and {@link https://docs.commercetools.com/api/projects/payments | Payment } defined in composable commerce
   * @returns Promise with mocking data containing operation status and PSP reference
   */
  public async refundPayment(request: RefundPaymentRequest): Promise<PaymentProviderModificationResponse> {
    return { outcome: PaymentModificationStatus.APPROVED, pspReference: request.payment.interfaceId as string };
  }

  /**
   * Create payment
   *
   * @remarks
   * Implementation to provide the mocking data for payment creation in external PSPs
   *
   * @param request - contains paymentType defined in composable commerce
   * @returns Promise with mocking data containing operation status and PSP reference
   */
  public async createPayment() {
    //TODO:: Add real types
    // this.validatePaymentMethod(request);
    //
    // const ctCart = await this.ctCartService.getCart({
    //   id: getCartIdFromContext(),
    // });
    //
    // const ctPayment = await this.ctPaymentService.createPayment({
    //   amountPlanned: await this.ctCartService.getPaymentAmount({
    //     cart: ctCart,
    //   }),
    //   paymentMethodInfo: {
    //     paymentInterface: getPaymentInterfaceFromContext() || 'mock',
    //   },
    //   ...(ctCart.customerId && {
    //     customer: {
    //       typeId: 'customer',
    //       id: ctCart.customerId,
    //     },
    //   }),
    //   ...(!ctCart.customerId &&
    //     ctCart.anonymousId && {
    //       anonymousId: ctCart.anonymousId,
    //     }),
    // });
    //
    // await this.ctCartService.addPayment({
    //   resource: {
    //     id: ctCart.id,
    //     version: ctCart.version,
    //   },
    //   paymentId: ctPayment.id,
    // });
    //
    // const pspReference = randomUUID().toString();
    //
    // const updatedPayment = await this.ctPaymentService.updatePayment({
    //   id: ctPayment.id,
    //   pspReference: pspReference,
    //   paymentMethod: request.data.paymentMethod.type,
    //   transaction: {
    //     type: 'Authorization',
    //     amount: ctPayment.amountPlanned,
    //     interactionId: pspReference,
    //     state: this.convertPaymentResultCode(request.data.paymentOutcome),
    //   },
    //   ...(request.data.paymentMethod.type === PaymentMethodType.PURCHASE_ORDER && {
    //     customFields: {
    //       typeKey: launchpadPurchaseOrderCustomType.key,
    //       fields: {
    //         [launchpadPurchaseOrderCustomType.purchaseOrderNumber]: request.data.paymentMethod.poNumber,
    //         [launchpadPurchaseOrderCustomType.invoiceMemo]: request.data.paymentMethod.invoiceMemo,
    //       },
    //     },
    //   }),
    // });
    //
    // return {
    //   paymentReference: updatedPayment.id,
    // };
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
