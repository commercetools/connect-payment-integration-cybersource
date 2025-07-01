import { randomUUID } from "node:crypto";
import {
      type Cart,
      type CommercetoolsCartService,
      type CommercetoolsPaymentService,
      healthCheckCommercetoolsPermissions,
      type Payment,
      statusHandler,
      type TransactionState,
      type TransactionType,
} from "@commercetools/connect-payments-sdk";
import type { PaymentAmount } from "@commercetools/connect-payments-sdk/dist/commercetools/types/payment.type";
import packageJSON from "../../package.json";
import { getConfig } from "../config/config";
import { CybersourceClient } from "../config/cybersource.client";
import type {
      CaptureContextAmountDetailsSchemaType,
      CybersourceCaptureContext,
      CybersourcePaymentResponse,
      CybersourcePaymentStatus,
      CybersourceTransactionDTO,
      PaymentResponseDTO,
      ProcessPaymentRequestDTO,
} from "../dtos/cybersource/cybersource-payment.dto";
import type { SupportedPaymentComponentsSchemaDTO } from "../dtos/operations/payment-componets.dto";
import { type PaymentIntentResponseSchemaDTO, PaymentModificationStatus } from "../dtos/operations/payment-intents.dto";
import type { TransactionDraftDTO, TransactionResponseDTO } from "../dtos/operations/transaction.dto";
import { getCartIdFromContext, getPaymentInterfaceFromContext } from "../libs/fastify/context/context";
import { appLogger, paymentSDK } from "../payment-sdk";
import AbstractPaymentService from "./abstract-payment.service";
import type {
      CancelPaymentRequest,
      CapturePaymentRequest,
      ConfigResponse,
      ModifyPayment,
      PaymentProviderModificationResponse,
      RefundPaymentRequest,
      StatusResponse,
} from "./types/operation.type";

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
                        environment: getConfig().cyberSourceEnvironment || "test",
                  });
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
                        clientVersion: "0.26",
                        targetOrigins: [`https://${targetOrigin}`],
                        allowedCardNetworks: this.getAllowedCardNetworks(),
                        allowedPaymentTypes: this.getAllowedPaymentTypes(),
                        country: request.country || "US",
                        locale: "en_US",
                        captureMandate: {
                              billingType: "FULL",
                              requestEmail: true,
                              requestPhone: true,
                              requestShipping: true,
                              showAcceptedNetworkIcons: true,
                        },
                        completeMandate: {
                              type: "AUTH",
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

                  const response = await this.cybersourceClient.post<string>(
                        "/up/v1/capture-contexts",
                        captureContextRequest,
                  );

                  appLogger.info(
                        {
                              statusCode: response.statusCode,
                              headers: response.headers,
                              data: response.data,
                        },
                        "Capture Context Response",
                  );

                  return response.data;
            } catch (error) {
                  appLogger.error(
                        {
                              message: error instanceof Error ? error.message : "Unknown error",
                              error,
                        },
                        "Capture Context Error",
                  );
                  throw error;
            }
      }

      async actionGetCheckoutCaptureContext(request: CaptureContextAmountDetailsSchemaType): Promise<string> {
            try {
                  const targetOrigin = getConfig().cybersourceTargetOrigin as string;
                  const captureContextRequest: CybersourceCaptureContext = {
                        clientVersion: "v2",
                        targetOrigins: [`https://${targetOrigin}`],
                        allowedCardNetworks: this.getAllowedCardNetworks(),
                        allowedPaymentTypes: ["CARD"],
                        country: request.country || "US",
                        locale: "en_US",
                        captureMandate: {
                              billingType: "FULL",
                              requestEmail: true,
                              requestPhone: true,
                              requestShipping: true,
                              showAcceptedNetworkIcons: true,
                        },
                        completeMandate: {
                              type: "AUTH",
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

                  const response = await this.cybersourceClient.post<string>(
                        "/microform/v2/sessions",
                        captureContextRequest,
                  );

                  appLogger.info(
                        {
                              statusCode: response.statusCode,
                        },
                        "Capture Context Response",
                  );

                  return response.data;
            } catch (error) {
                  appLogger.error(
                        {
                              message: error instanceof Error ? error.message : "Unknown error",
                              error,
                        },
                        "Capture Context Error",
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
                                    "manage_payments",
                                    "view_sessions",
                                    "view_api_clients",
                                    "manage_orders",
                                    "introspect_oauth_tokens",
                                    "manage_checkout_payment_intents",
                                    "manage_types",
                              ],
                              ctAuthorizationService: paymentSDK.ctAuthorizationService,
                              projectKey: config.projectKey,
                        }),
                        async () => {
                              /*
                               * This check verifies if the Cybersource API is accessible
                               * by making a request to the payments options endpoint.
                               */

                              const body = {
                                    clientReferenceInformation: {
                                          code: "TC50171_3",
                                    },
                                    processingInformation: {
                                          actionList: ["AP_OPTIONS"],
                                    },
                                    paymentOptions: {
                                          limit: "100",
                                          offset: "1000",
                                    },
                                    paymentInformation: {
                                          paymentType: {
                                                name: "bankTransfer",
                                                method: {
                                                      name: "p24",
                                                      type: "",
                                                },
                                          },
                                    },
                              };

                              try {
                                    const response = await this.cybersourceClient.post<PaymentResponseDTO>(
                                          "pts/v2/payments-options",
                                          body,
                                    );
                                    return {
                                          name: "Cybersource API Status",
                                          status: "UP",
                                          message: "Cybersource API is accessible",
                                          details: {
                                                paymentOptions: response.data.paymentOptions,
                                          },
                                    };
                              } catch (e) {
                                    return {
                                          name: "Cybersource API Status",
                                          status: "DOWN",
                                          message: "Unable to connect to Cybersource API",
                                          details: {
                                                error: e instanceof Error ? e.message : "Unknown error",
                                          },
                                    };
                              }
                        },

                        () => {
                              const {
                                    cybersourceMerchantId,
                                    cybersourceSecretKey,
                                    cyberSourceEnvironment,
                                    cybersourceKeyId,
                              } = config;
                              const hasRequiredConfig =
                                    Boolean(cybersourceMerchantId) &&
                                    Boolean(cybersourceSecretKey) &&
                                    Boolean(cybersourceKeyId) &&
                                    Boolean(cyberSourceEnvironment);

                              return {
                                    name: "Cybersource Configuration Check",
                                    status: hasRequiredConfig ? "UP" : "DOWN",
                                    ...(hasRequiredConfig
                                          ? {
                                                  message: "Cybersource configuration is complete",
                                            }
                                          : {
                                                  message: "Cybersource configuration is incomplete. Please check your environment variables.",
                                                  details: {
                                                        error: "Missing required Cybersource configuration variables",
                                                        missingFields: [
                                                              !cybersourceMerchantId && "CYBERSOURCE_MERCHANT_ID",
                                                              !cybersourceSecretKey && "CYBERSOURCE_SECRET_KEY",
                                                              !cybersourceKeyId && "CYBERSOURCE_KEY_ID",
                                                              !cyberSourceEnvironment && "CYBERSOURCE_ENVIRONMENT",
                                                        ].filter(Boolean),
                                                  },
                                            }),
                              };
                        },
                  ],
                  metadataFn: async () => ({
                        name: packageJSON.name,
                        description: packageJSON.description,
                        "@commercetools/connect-payments-sdk":
                              packageJSON.dependencies["@commercetools/connect-payments-sdk"],
                        axios: packageJSON.dependencies.axios,
                  }),
            })();

            return handler.body;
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
                        (transaction) => transaction.type === "Authorization",
                  )?.interactionId;

                  appLogger.info(
                        {
                              paymentId: payment.id,
                              captureRequest,
                              interfaceId: request.merchantReference,
                        },
                        "Capturing payment",
                  );

                  const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
                        `/pts/v2/payments/${interactionId}/captures`,
                        captureRequest,
                  );

                  appLogger.info(
                        {
                              paymentId: response.data.id,
                              status: response.data.status,
                              reasonCode: response.data.processingInformation?.reasonCode,
                        },
                        "Payment captured successfully",
                  );

                  const paymentStatus = this.convertCaptureStatusToTransactionState(response.data.status);

                  await this.ctPaymentService.updatePayment({
                        id: payment.id,
                        pspReference: response.data.id,
                        transaction: {
                              type: "Charge",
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
                  appLogger.error(
                        {
                              error: error instanceof Error ? error.message : "Unknown error",
                        },
                        "Failed to capture payment",
                  );

                  if (error && typeof error === "object" && "name" in error && error.name === "CybersourceError") {
                        const cybersourceError = error as {
                              name: string;
                              details?: {
                                    reason?: string;
                                    message?: string;
                                    status?: string;
                              };
                        };
                        if (cybersourceError.details?.reason === "TRANSACTION_ALREADY_SETTLED") {
                              const customError = new Error(
                                    cybersourceError.details.message || "The transaction has already been settled.",
                              );
                              customError.name = "TransactionAlreadySettled";
                              throw customError;
                        }
                        throw error;
                  }

                  throw new Error("Unable to capture payment with Cybersource");
            }
      }

      public async cancelPayment(request: CancelPaymentRequest): Promise<PaymentProviderModificationResponse> {
            try {
                  const payment = request.payment;

                  const interactionId = payment.transactions.find(
                        (transaction) => transaction.type === "Authorization",
                  )?.interactionId;

                  const voidRequest = {
                        clientReferenceInformation: {
                              code: "TC50171_3",
                        },
                        orderInformation: {
                              amountDetails: {
                                    totalAmount: (payment.amountPlanned.centAmount / 100).toFixed(2),
                                    currency: payment.amountPlanned.currencyCode,
                              },
                        },
                        reason: request.reason,
                  };

                  appLogger.info(
                        {
                              voidRequest,
                        },
                        "Sending void request to Cybersource",
                  );

                  const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
                        `/pts/v2/payments/${interactionId}/reversals`,
                        voidRequest,
                  );

                  appLogger.info(
                        {
                              paymentId: response.data.id,
                              status: response.data.status,
                              reasonCode: response.data.processingInformation?.reasonCode,
                        },
                        "Payment cancelled successfully",
                  );

                  const paymentStatus = this.convertReversalStatusToTransactionState(response.data.status);

                  await this.ctPaymentService.updatePayment({
                        id: payment.id,
                        pspReference: response.data.id,
                        transaction: {
                              type: "CancelAuthorization",
                              amount: payment.amountPlanned,
                              state: paymentStatus,
                              interactionId: response.data.id,
                        },
                  });

                  return {
                        outcome: this.convertCybersourceStatusToOutcome(response.data.status),
                        pspReference: response.data.id,
                  };
            } catch (error: unknown) {
                  appLogger.error(
                        {
                              error: error instanceof Error ? error.message : "Unknown error",
                        },
                        "Failed to cancel payment",
                  );

                  // Handle specific Cybersource errors
                  if (error && typeof error === "object" && "name" in error && error.name === "CybersourceError") {
                        const cybersourceError = error as {
                              name: string;
                              details?: {
                                    reason?: string;
                                    message?: string;
                                    status?: string;
                              };
                        };
                        if (cybersourceError.details?.reason === "TRANSACTION_ALREADY_REVERSED_OR_SETTLED") {
                              const customError = new Error(
                                    cybersourceError.details.message ||
                                          "The transaction has already been settled or reversed.",
                              );
                              customError.name = "TransactionAlreadyReversedOrSettled";
                              throw customError;
                        }
                        // Re-throw other Cybersource errors with their original details
                        throw error;
                  }

                  throw new Error("Unable to cancel payment with Cybersource");
            }
      }

      public async refundPayment(request: RefundPaymentRequest): Promise<PaymentProviderModificationResponse> {
            try {
                  const payment = request.payment;

                  const chargeTransaction = payment.transactions.find((transaction) => transaction.type === "Charge");

                  if (!chargeTransaction?.interactionId) {
                        throw new Error("No charge transaction found to refund");
                  }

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

                  appLogger.info(
                        {
                              refundRequest,
                        },
                        "Sending refund request to Cybersource",
                  );

                  const response = await this.cybersourceClient.post<CybersourcePaymentResponse>(
                        `/pts/v2/payments/${chargeTransaction.interactionId}/refunds`,
                        refundRequest,
                  );

                  appLogger.info(
                        {
                              paymentId: response.data.id,
                              status: response.data.status,
                              reasonCode: response.data.processingInformation?.reasonCode,
                        },
                        "Payment refunded successfully",
                  );

                  const paymentStatus = this.convertRefundStatusToTransactionState(response.data.status);

                  await this.ctPaymentService.updatePayment({
                        id: payment.id,
                        pspReference: response.data.id,
                        transaction: {
                              type: "Refund",
                              amount: {
                                    currencyCode: request.amount.currencyCode,
                                    centAmount: request.amount.centAmount,
                              },
                              state: paymentStatus,
                              interactionId: response.data.id,
                        },
                  });

                  return {
                        outcome: this.convertCybersourceStatusToOutcome(response.data.status),
                        pspReference: response.data.id,
                  };
            } catch (error: unknown) {
                  appLogger.error(
                        {
                              error: error instanceof Error ? error.message : "Unknown error",
                        },
                        "Failed to refund payment",
                  );

                  // Handle specific Cybersource errors
                  if (error && typeof error === "object" && "name" in error && error.name === "CybersourceError") {
                        const cybersourceError = error as {
                              name: string;
                              details?: {
                                    reason?: string;
                                    message?: string;
                                    status?: string;
                              };
                        };
                        if (
                              cybersourceError.details?.reason === "TRANSACTION_ALREADY_REFUNDED" ||
                              cybersourceError.details?.reason === "TRANSACTION_ALREADY_REVERSED_OR_SETTLED"
                        ) {
                              const customError = new Error(
                                    cybersourceError.details.message ||
                                          "The transaction has already been refunded or settled.",
                              );
                              customError.name = "TransactionAlreadyRefunded";
                              throw customError;
                        }
                        // Re-throw other Cybersource errors with their original details
                        throw error;
                  }

                  throw new Error("Unable to refund payment with Cybersource");
            }
      }

      verifyCybersourceToken(transientToken: string): CybersourceTransactionDTO {
            if (!transientToken) {
                  const error = new Error("Transient token is required");
                  error.name = "ErrorInvalidTransientToken";
                  throw error;
            }

            const [, payloadBase64] = transientToken.split(".");
            const payload = JSON.parse(atob(payloadBase64));

            return payload;
      }

      async authorizeCybersourcePayment(
            transientTokenJwt: string,
            ctCart: Cart,
            amountPlanned: PaymentAmount,
            billToOverride?: ProcessPaymentRequestDTO["billTo"],
            shipToOverride?: ProcessPaymentRequestDTO["shipTo"],
      ): Promise<CybersourceTransactionDTO> {
            appLogger.info({ ctCart }, "Authorizing Cybersource payment");

            appLogger.info({ billToOverride, shipToOverride }, "Using provided billing and shipping information");

            const billTo = billToOverride || {
                  firstName: ctCart.billingAddress?.firstName,
                  lastName: ctCart.billingAddress?.lastName,
                  address1: ctCart.billingAddress?.streetName,
                  locality: ctCart.billingAddress?.city,
                  administrativeArea: ctCart.billingAddress?.state,
                  postalCode: ctCart.billingAddress?.postalCode,
                  country: ctCart.billingAddress?.country,
                  email: ctCart.billingAddress?.email,
                  phoneNumber: ctCart.billingAddress?.phone,
            };

            const shipTo = shipToOverride || {
                  firstName: ctCart.shippingAddress?.firstName,
                  lastName: ctCart.shippingAddress?.lastName,
                  address1: ctCart.shippingAddress?.streetName,
                  locality: ctCart.shippingAddress?.city,
                  administrativeArea: ctCart.shippingAddress?.state,
                  postalCode: ctCart.shippingAddress?.postalCode,
                  country: ctCart.shippingAddress?.country,
            };

            const body = {
                  clientReferenceInformation: {
                        code: "TC50171_3",
                  },
                  orderInformation: {
                        amountDetails: {
                              totalAmount: (amountPlanned.centAmount / 100).toFixed(2),
                              currency: amountPlanned.currencyCode,
                        },
                        billTo,
                        shipTo,
                  },
                  tokenInformation: {
                        transientTokenJwt,
                  },
            };

            const response = await this.cybersourceClient.post<CybersourcePaymentResponse>("/pts/v2/payments", body);

            return response.data;
      }

      async createCommercetoolsPayment(
            transientToken: string,
            billTo?: ProcessPaymentRequestDTO["billTo"],
            shipTo?: ProcessPaymentRequestDTO["shipTo"],
      ): Promise<Payment> {
            try {
                  this.verifyCybersourceToken(transientToken);
                  const cartId = getCartIdFromContext();

                  if (!cartId) {
                        const error = new Error("Session not active or missing cart ID");
                        error.name = "ErrorSessionNotActive";
                        throw error;
                  }

                  const ctCart = await this.ctCartService.getCart({
                        id: cartId,
                  });

                  const amountPlanned = await this.ctCartService.getPaymentAmount({
                        cart: ctCart,
                  });

                  const authorization = await this.authorizeCybersourcePayment(
                        transientToken,
                        ctCart,
                        amountPlanned,
                        billTo,
                        shipTo,
                  );

                  const state = this.convertCybersourceStatusToTransactionState(authorization.status);

                  const ctPayment = await this.ctPaymentService.createPayment({
                        amountPlanned,
                        paymentMethodInfo: {
                              paymentInterface: getPaymentInterfaceFromContext() || "cybersource",
                        },
                        ...(ctCart.customerId && {
                              customer: {
                                    typeId: "customer",
                                    id: ctCart.customerId,
                              },
                        }),
                        transactions: [
                              {
                                    type: "Authorization",
                                    amount: amountPlanned,
                                    state: state,
                                    interactionId: authorization.id,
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
                        {
                              error: error instanceof Error ? error.message : "Unknown error",
                        },
                        "Failed to create commercetools payment",
                  );
                  // Preserve the original error message instead of throwing a generic one
                  throw error;
            }
      }

      public async handleTransaction(transactionDraft: TransactionDraftDTO): Promise<TransactionResponseDTO> {
            const TRANSACTION_AUTHORIZATION_TYPE: TransactionType = "Authorization";
            const TRANSACTION_STATE_SUCCESS: TransactionState = "Success";
            const TRANSACTION_STATE_FAILURE: TransactionState = "Failure";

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
                              state: "Pending",
                        },
                  };
            }

            return {
                  transactionStatus: {
                        errors: [
                              {
                                    code: "PaymentRejected",
                                    message: `Payment '${newlyCreatedPayment.id}' has been rejected.`,
                              },
                        ],
                        state: "Failed",
                  },
            };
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
                  const returnUrl = payment.custom?.fields?.returnUrl || "/";

                  return { redirectUrl: returnUrl };
            } catch (error: unknown) {
                  appLogger.error(
                        {
                              error: error instanceof Error ? error.message : "Unknown error",
                        },
                        "Failed to confirm payment",
                  );
                  throw new Error("Unable to confirm payment with Cybersource");
            }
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
                  "Processing payment modification request",
            );

            const payment = await this.ctPaymentService.getPayment({
                  id: opts.paymentId,
            });

            appLogger.info(
                  {
                        payment,
                  },
                  "Retrieved payment details for modification",
            );

            if (!payment) {
                  throw new Error(`Payment with ID ${opts.paymentId} not found`);
            }

            let response: PaymentProviderModificationResponse;

            switch (action.action) {
                  case "cancelPayment":
                        response = await this.cancelPayment({
                              payment,
                              merchantReference: action.merchantReference || payment.interfaceId,
                        });
                        break;
                  case "capturePayment":
                        response = await this.capturePayment({
                              amount: action.amount,
                              payment,
                              merchantReference: action.merchantReference,
                        });
                        break;
                  case "refundPayment":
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

      getSupportedPaymentComponents(): Promise<SupportedPaymentComponentsSchemaDTO> {
            throw new Error("Method not implemented.");
      }

      private convertCybersourceStatusToOutcome(status?: string): PaymentModificationStatus {
            const s = status ? status.toUpperCase() : "";

            // Success/approved states
            if (
                  [
                        "AUTHORIZED",
                        "APPROVED",
                        "PARTIAL_AUTHORIZED",
                        "AUTHORIZED_PENDING_REVIEW",
                        "PENDING_AUTHENTICATION",
                  ].includes(s)
            ) {
                  return PaymentModificationStatus.APPROVED;
            }
            // Pending states
            if (["PENDING_AUTHENTICATION", "AUTHORIZED_PENDING_REVIEW"].includes(s)) {
                  return PaymentModificationStatus.RECEIVED;
            }
            // Declined/failure states
            if (["DECLINED", "AUTHORIZED_RISK_DECLINED", "INVALID_REQUEST", "SERVER_ERROR", "REJECTED"].includes(s)) {
                  return PaymentModificationStatus.REJECTED;
            }
            // Fallback
            return PaymentModificationStatus.REJECTED;
      }

      private convertCybersourceStatusToTransactionState(status?: CybersourcePaymentStatus): TransactionState {
            switch (status?.toUpperCase()) {
                  case "AUTHORIZED":
                  case "PARTIAL_AUTHORIZED":
                  case "AUTHORIZED_PENDING_REVIEW":
                  case "PENDING_AUTHENTICATION":
                        return "Pending";
                  case "DECLINED":
                  case "AUTHORIZED_RISK_DECLINED":
                  case "INVALID_REQUEST":
                  case "SERVER_ERROR":
                        return "Failure";
                  default:
                        return "Initial";
            }
      }

      /**
       * Converts CyberSource Capture API status/reason to TransactionState
       */
      private convertCaptureStatusToTransactionState(status: string): TransactionState {
            const s = status?.toUpperCase();
            if (s === "PENDING") return "Pending";
            if (s === "INVALID_REQUEST" || s === "SERVER_ERROR") return "Failure";
            return "Initial";
      }

      /**
       * Converts CyberSource Reversal API status/reason to TransactionState
       */
      private convertReversalStatusToTransactionState(status: string): TransactionState {
            const s = status?.toUpperCase();
            if (s === "REVERSED") return "Success";
            if (s === "SERVER_ERROR" || s === "INVALID_REQUEST") return "Failure";
            return "Initial";
      }

      /**
       * Converts CyberSource Refund API status/reason to TransactionState
       */
      private convertRefundStatusToTransactionState(status: string): TransactionState {
            const s = status?.toUpperCase();
            if (s === "PENDING") return "Pending";
            if (s === "INVALID_REQUEST" || s === "SERVER_ERROR") return "Failure";
            return "Initial";
      }

      private getAllowedCardNetworks(): string[] {
            const config = getConfig();
            const allowedNetworksEnv = config.allowedCardNetworks || "VISA,MASTERCARD,AMEX";
            return allowedNetworksEnv.split(",").map((network: string) => network.trim());
      }

      private getAllowedPaymentTypes(): string[] {
            const config = getConfig();
            const allowedPaymentTypesEnv = config.allowedPaymentTypes || "PANENTRY,CLICKTOPAY,GOOGLEPAY,APPLEPAY";
            return allowedPaymentTypesEnv.split(",").map((type: string) => type.trim());
      }
}
