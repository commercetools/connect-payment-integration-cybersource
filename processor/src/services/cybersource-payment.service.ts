import { randomUUID } from "node:crypto";
import {
	type Cart,
	type CommercetoolsCartService,
	type CommercetoolsPaymentService,
	CurrencyConverters,
	ErrorInvalidOperation,
	ErrorRequiredField,
	healthCheckCommercetoolsPermissions,
	statusHandler,
	type TransactionState,
	type TransactionType,
} from "@commercetools/connect-payments-sdk";
import type { PaymentAmount } from "@commercetools/connect-payments-sdk/dist/commercetools/types/payment.type";
import packageJSON from "../../package.json";
import { getConfig } from "../config/config";
import {
	CybersourceClient,
	wrapCybersourceError,
} from "../config/cybersource.client";
import type {
	CybersourceCaptureContext,
	CybersourcePaymentResponse,
	CybersourcePaymentStatus,
	CybersourceTransactionDTO,
	PaymentResponseDTO,
} from "../dtos/cybersource/cybersource-payment.dto";
import type { SupportedPaymentComponentsSchemaDTO } from "../dtos/operations/payment-componets.dto";
import {
	type PaymentIntentResponseSchemaDTO,
	PaymentModificationStatus,
} from "../dtos/operations/payment-intents.dto";
import type {
	AuthorizedPayment,
	TransactionDraftDTO,
	TransactionResponseDTO,
} from "../dtos/operations/transaction.dto";
import { CybersourceSessionError } from "../errors/cybersource-api.error";
import {
	getCartIdFromContext,
	getPaymentInterfaceFromContext,
} from "../libs/fastify/context/context";
import { appLogger, paymentSDK } from "../payment-sdk";
import AbstractPaymentService from "./abstract-payment.service";
import { CreatePaymentConverter } from "./converters/create-payment.converter";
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

const CYBERSOURCE_FLEX_MICROFORM_CLIENT_VERSION = "v2";
const CYBERSOURCE_UNIFIED_CHECKOUT_CLIENT_VERSION = "0.26";

export default class CybersourcePaymentService extends AbstractPaymentService {
	private readonly cybersourceClient: CybersourceClient;
	private readonly createPaymentConverter: CreatePaymentConverter;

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
		this.createPaymentConverter = new CreatePaymentConverter();
	}

	public async config(): Promise<ConfigResponse> {
		const config = getConfig();
		return {
			clientKey: config.cybersourceSecretKey,
			environment: config.cyberSourceEnvironment,
		};
	}

	async actionGetUnifiedCheckoutCaptureContext(): Promise<{
		captureContext: string;
		paymentReference: string;
	}> {
		try {
			const cartId = getCartIdFromContext();
			if (!cartId) {
				throw new CybersourceSessionError(
					"Cart ID not found in session context",
				);
			}

			const ctCart = await this.ctCartService.getCart({ id: cartId });

			this.createPaymentConverter.validateBillingInformation(ctCart);

			// Get the planned payment amount
			const amountPlanned = await this.ctCartService.getPaymentAmount({
				cart: ctCart,
			});

			// Create a commercetools payment without transactions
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
				...(!ctCart.customerId &&
					ctCart.anonymousId && {
						anonymousId: ctCart.anonymousId,
					}),
			});

			// Link payment to cart
			await this.ctCartService.addPayment({
				resource: {
					id: ctCart.id,
					version: ctCart.version,
				},
				paymentId: ctPayment.id,
			});

			const captureContextRequest = await this.createCaptureContextData(
				ctCart,
				CYBERSOURCE_UNIFIED_CHECKOUT_CLIENT_VERSION,
			);

			const response = await this.cybersourceClient.post<string>(
				"/up/v1/capture-contexts",
				captureContextRequest,
			);

			appLogger.info(
				{
					statusCode: response.statusCode,
					headers: response.headers,
					data: response.data,
					paymentId: ctPayment.id,
				},
				"Capture Context Response with Payment",
			);

			return {
				captureContext: response.data,
				paymentReference: ctPayment.id,
			};
		} catch (error) {
			throw wrapCybersourceError(error);
		}
	}

	private async createCaptureContextData(
		ctCart: Cart,
		clientVersion: string,
		paymentMethods?: string[],
	): Promise<CybersourceCaptureContext> {
		const { currencyCode, centAmount, fractionDigits } =
			await this.ctCartService.getPlannedPaymentAmount({ cart: ctCart });

		const totalAmount = CurrencyConverters.convert(centAmount, fractionDigits);

		const currency = currencyCode;

		const country = this.createPaymentConverter.getCountryCode(ctCart);

		const billTo = this.createPaymentConverter.convertBillingAddress(ctCart);

		const targetOrigin = getConfig().cybersourceTargetOrigin as string;
		return {
			clientVersion: clientVersion,
			targetOrigins: [`https://${targetOrigin}`],
			allowedCardNetworks: this.getAllowedCardNetworks(),
			allowedPaymentTypes: paymentMethods
				? paymentMethods
				: this.getAllowedPaymentTypes(),
			country: country,
			locale: ctCart.locale || "en",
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
					totalAmount: totalAmount,
					currency: currency,
				},
				billTo,
			},
		};
	}

	async actionGetCheckoutCaptureContext(): Promise<{
		captureContext: string;
		paymentReference: string;
	}> {
		try {
			const cartId = getCartIdFromContext();
			if (!cartId) {
				throw new CybersourceSessionError(
					"Cart ID not found in session context",
				);
			}

			const ctCart = await this.ctCartService.getCart({ id: cartId });

			this.createPaymentConverter.validateBillingInformation(ctCart);

			// Get the planned payment amount
			const amountPlanned = await this.ctCartService.getPaymentAmount({
				cart: ctCart,
			});

			// Create a commercetools payment without transactions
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
				...(!ctCart.customerId &&
					ctCart.anonymousId && {
						anonymousId: ctCart.anonymousId,
					}),
			});

			// Link payment to cart
			await this.ctCartService.addPayment({
				resource: {
					id: ctCart.id,
					version: ctCart.version,
				},
				paymentId: ctPayment.id,
			});

			const captureContextRequest = await this.createCaptureContextData(
				ctCart,
				CYBERSOURCE_FLEX_MICROFORM_CLIENT_VERSION,
				["CARD"],
			);

			appLogger.info(
				{
					captureContextRequest,
					paymentId: ctPayment.id,
				},
				"Capture Context Request with Payment",
			);

			const response = await this.cybersourceClient.post<string>(
				"/microform/v2/sessions",
				captureContextRequest,
			);

			appLogger.info(
				{
					statusCode: response.statusCode,
					paymentId: ctPayment.id,
				},
				"Capture Context Response with Payment",
			);

			return {
				captureContext: response.data,
				paymentReference: ctPayment.id,
			};
		} catch (error) {
			throw wrapCybersourceError(error);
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
					 * by making a request to the payment options endpoint.
					 */

					const body = {
						clientReferenceInformation: {
							code: `HEALTH_CHECK_${randomUUID()}`,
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
						const response =
							await this.cybersourceClient.post<PaymentResponseDTO>(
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
									message:
										"Cybersource configuration is incomplete. Please check your environment variables.",
									details: {
										error:
											"Missing required Cybersource configuration variables",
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

	public async capturePayment(
		request: CapturePaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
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

			const response =
				await this.cybersourceClient.post<CybersourcePaymentResponse>(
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

			const paymentStatus = this.convertCaptureStatusToTransactionState(
				response.data.status,
			);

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
			throw wrapCybersourceError(error);
		}
	}

	public async cancelPayment(
		request: CancelPaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
		try {
			const payment = request.payment;

			const interactionId = payment.transactions.find(
				(transaction) => transaction.type === "Authorization",
			)?.interactionId;

			if (!interactionId) {
				throw new ErrorInvalidOperation(
					"Cannot cancel payment: No authorization transaction found",
				);
			}

			const voidRequest = {
				clientReferenceInformation: {
					code: payment.id,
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

			const response =
				await this.cybersourceClient.post<CybersourcePaymentResponse>(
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

			const paymentStatus = this.convertReversalStatusToTransactionState(
				response.data.status,
			);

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
			throw wrapCybersourceError(error);
		}
	}

	public async refundPayment(
		request: RefundPaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
		try {
			const payment = request.payment;

			const chargeTransaction = payment.transactions.find(
				(transaction) => transaction.type === "Charge",
			);

			if (!chargeTransaction?.interactionId) {
				throw new ErrorInvalidOperation(
					"No charge transaction found to refund",
				);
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

			const response =
				await this.cybersourceClient.post<CybersourcePaymentResponse>(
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

			const paymentStatus = this.convertRefundStatusToTransactionState(
				response.data.status,
			);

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
			throw wrapCybersourceError(error);
		}
	}

	verifyCybersourceToken(transientToken: string): CybersourceTransactionDTO {
		if (!transientToken) {
			throw new ErrorRequiredField("transientToken", {
				fields: {
					message: "Transient token is required",
				},
			});
		}

		const [, payloadBase64] = transientToken.split(".");
		return JSON.parse(atob(payloadBase64));
	}

	async authorizeCybersourcePayment(
		transientTokenJwt: string,
		ctCart: Cart,
		amountPlanned: PaymentAmount,
	): Promise<CybersourceTransactionDTO> {
		this.createPaymentConverter.validateBillingInformation(ctCart);
		this.createPaymentConverter.validateShippingAddress(ctCart);
		const billTo = this.createPaymentConverter.convertBillingAddress(ctCart);
		const shipTo = this.createPaymentConverter.convertShippingAddress(ctCart);

		const body = {
			clientReferenceInformation: {
				code: ctCart.id,
			},
			orderInformation: {
				amountDetails: {
					totalAmount: (amountPlanned.centAmount / 100).toFixed(
						amountPlanned.fractionDigits,
					),
					currency: amountPlanned.currencyCode,
				},
				billTo,
				shipTo,
			},
			tokenInformation: {
				transientTokenJwt,
			},
		};

		const response =
			await this.cybersourceClient.post<CybersourcePaymentResponse>(
				"/pts/v2/payments",
				body,
			);

		return response.data;
	}

	async createCommercetoolsPayment(
		transientToken: string,
		paymentReference?: string,
	): Promise<AuthorizedPayment> {
		try {
			this.verifyCybersourceToken(transientToken);
			const cartId = getCartIdFromContext();

			if (!cartId) {
				throw new CybersourceSessionError(
					"Session not active or missing cart ID",
				);
			}

			const ctCart = await this.ctCartService.getCart({
				id: cartId,
			});

			const amountPlanned = await this.ctCartService.getPaymentAmount({
				cart: ctCart,
			});

			this.createPaymentConverter.validateBillingInformation(ctCart);

			// If paymentReference is provided, update existing payment
			if (paymentReference) {
				// Get the existing payment
				const existingPayment = await this.ctPaymentService.getPayment({
					id: paymentReference,
				});

				if (!existingPayment) {
					throw new ErrorInvalidOperation(
						`Payment with reference ${paymentReference} not found`,
					);
				}

				// Validate that the payment amount matches
				if (
					existingPayment.amountPlanned.centAmount !== amountPlanned.centAmount ||
					existingPayment.amountPlanned.currencyCode !== amountPlanned.currencyCode
				) {
					throw new ErrorInvalidOperation(
						`Payment amount mismatch. Expected ${amountPlanned.centAmount} ${amountPlanned.currencyCode}, got ${existingPayment.amountPlanned.centAmount} ${existingPayment.amountPlanned.currencyCode}`,
					);
				}

				// Authorize the payment with CyberSource
				const authorization = await this.authorizeCybersourcePayment(
					transientToken,
					ctCart,
					amountPlanned,
				);

				const state = this.convertCybersourceStatusToTransactionState(
					authorization.status,
				);

				// Update the existing payment with the authorization transaction
				const updatedPayment = await this.ctPaymentService.updatePayment({
					id: paymentReference,
					pspReference: authorization.id,
					transaction: {
						type: "Authorization",
						amount: amountPlanned,
						state: state,
						interactionId: authorization.id,
					},
				});

				return { ...updatedPayment, pspReference: authorization.id };
			}

			// Fallback: Create new payment (for backward compatibility)
			const authorization = await this.authorizeCybersourcePayment(
				transientToken,
				ctCart,
				amountPlanned,
			);

			const state = this.convertCybersourceStatusToTransactionState(
				authorization.status,
			);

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

			return { ...ctPayment, pspReference: authorization.id };
		} catch (error) {
			throw wrapCybersourceError(error);
		}
	}

	public async handleTransaction(
		transactionDraft: TransactionDraftDTO,
	): Promise<TransactionResponseDTO> {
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

		const isBelowSuccessStateThreshold =
			amountPlanned.centAmount < maxCentAmountIfSuccess;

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

	public async modifyPayment(
		opts: ModifyPayment,
	): Promise<PaymentIntentResponseSchemaDTO> {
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
			throw new ErrorInvalidOperation(
				`Payment with ID ${opts.paymentId} not found`,
			);
		}

		let response: PaymentProviderModificationResponse;

		switch (action.action) {
			case "cancelPayment":
				response = await this.cancelPayment({
					payment,
					merchantReference: action.merchantReference || payment.interfaceId,
					reason: "Payment cancelled",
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
		return Promise.resolve({
			dropins: [],
			components: [
				{
					type: "card",
				},
			],
		});
	}

	private convertCybersourceStatusToOutcome(
		status?: string,
	): PaymentModificationStatus {
		const s = status ? status.toUpperCase() : "";

		// Success/approved states
		if (
			[
				"AUTHORIZED",
				"APPROVED",
				"PARTIAL_AUTHORIZED",
				"AUTHORIZED_PENDING_REVIEW",
				"PENDING_AUTHENTICATION",
				"PENDING",
				"REVERSED",
			].includes(s)
		) {
			return PaymentModificationStatus.APPROVED;
		}
		// Pending states
		if (["PENDING_AUTHENTICATION", "AUTHORIZED_PENDING_REVIEW"].includes(s)) {
			return PaymentModificationStatus.RECEIVED;
		}
		// Declined/failure states
		if (
			[
				"DECLINED",
				"AUTHORIZED_RISK_DECLINED",
				"INVALID_REQUEST",
				"SERVER_ERROR",
				"REJECTED",
			].includes(s)
		) {
			return PaymentModificationStatus.REJECTED;
		}
		// Fallback
		return PaymentModificationStatus.REJECTED;
	}

	private convertCybersourceStatusToTransactionState(
		status?: CybersourcePaymentStatus,
	): TransactionState {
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
	private convertCaptureStatusToTransactionState(
		status: string,
	): TransactionState {
		const s = status?.toUpperCase();
		if (s === "PENDING") return "Pending";
		if (s === "INVALID_REQUEST" || s === "SERVER_ERROR") return "Failure";
		return "Initial";
	}

	/**
	 * Converts CyberSource Reversal API status/reason to TransactionState
	 */
	private convertReversalStatusToTransactionState(
		status: string,
	): TransactionState {
		const s = status?.toUpperCase();
		if (s === "REVERSED") return "Success";
		if (s === "SERVER_ERROR" || s === "INVALID_REQUEST") return "Failure";
		return "Initial";
	}

	/**
	 * Converts CyberSource Refund API status/reason to TransactionState
	 */
	private convertRefundStatusToTransactionState(
		status: string,
	): TransactionState {
		const s = status?.toUpperCase();
		if (s === "PENDING") return "Pending";
		if (s === "INVALID_REQUEST" || s === "SERVER_ERROR") return "Failure";
		return "Initial";
	}

	private getAllowedCardNetworks(): string[] {
		const config = getConfig();
		const allowedNetworksEnv = config.allowedCardNetworks;
		return allowedNetworksEnv
			.split(",")
			.map((network: string) => network.trim());
	}

	private getAllowedPaymentTypes(): string[] {
		const config = getConfig();
		const allowedPaymentTypesEnv = config.allowedPaymentTypes;
		return allowedPaymentTypesEnv.split(",").map((type: string) => type.trim());
	}
}
