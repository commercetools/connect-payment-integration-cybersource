import { CardBuilder } from "../components/payment-methods/card/card";
import { CybersourcePaymentSDK } from "../cybersource-payment-s-d-k.ts";

import type {
	EnablerOptions,
	PaymentComponentBuilder,
	PaymentEnabler,
	PaymentResult,
} from "./payment-enabler";
import { DropinEmbeddedBuilder } from "../dropin/dropin-embedded";

declare global {
	interface ImportMeta {
		env: Record<string, string>;
	}
}

export type BaseOptions = {
	sdk: CybersourcePaymentSDK;
	processorUrl: string;
	sessionId: string;
	environment: string;
	locale?: string;
	authToken?: string;
	onComplete: (result: PaymentResult) => void;
	onError: (error?: Error) => void;
};

export class CybersourcePaymentEnabler implements PaymentEnabler {
	setupData: Promise<{
		baseOptions: BaseOptions;
		supportedComponents: Map<
			string,
			new (
				baseOptions: BaseOptions,
			) => PaymentComponentBuilder
		>;
	}>;

	constructor(options: EnablerOptions) {
		this.setupData = CybersourcePaymentEnabler._Setup(options);
	}

	private static _Setup = async (
		options: EnablerOptions,
	): Promise<{
		baseOptions: BaseOptions;
		supportedComponents: Map<
			string,
			new (
				baseOptions: BaseOptions,
			) => PaymentComponentBuilder
		>;
	}> => {
		try {
			const headers: Record<string, string> = {
				"Content-Type": "application/json",
				"X-Session-Id": options.sessionId,
			};

			if (options.authToken) {
				headers.Authorization = `Bearer ${options.authToken}`;
			}

			const configResponse = await fetch(
				`${options.processorUrl}/operations/config`,
				{
					method: "GET",
					headers,
				},
			);

			if (!configResponse.ok) {
				console.error(`Failed to fetch config: ${configResponse.statusText}`);
				throw new Error(`Failed to fetch config: ${configResponse.statusText}`);
			}

			const configJson = await configResponse.json();

			const sdkOptions = {
				environment: configJson.environment || "test",
				authToken: options.authToken,
			};

			const sdk = new CybersourcePaymentSDK(sdkOptions);

			const componentBuilders = {
				card: CardBuilder,
			};

			const dropinBuilders = {
				embedded: DropinEmbeddedBuilder,
			};

			const supportedComponents = new Map();
			for (const [type, builder] of Object.entries(componentBuilders)) {
				supportedComponents.set(type, builder);
			}

			const supportedDropins = new Map();
			for (const [type, builder] of Object.entries(dropinBuilders)) {
				supportedDropins.set(type, builder);
			}

			return {
				baseOptions: {
					sdk,
					processorUrl: options.processorUrl,
					sessionId: options.sessionId,
					environment: sdkOptions.environment,
					authToken: options.authToken,
					onComplete: options.onComplete || (() => {}),
					onError: options.onError || (() => {}),
				},
				supportedComponents,
			};
		} catch (error) {
			console.error("Error fetching config:", error);
			const sdkOptions = {
				environment: "test",
				authToken: options.authToken,
			};

			const sdk = new CybersourcePaymentSDK(sdkOptions);

			return {
				baseOptions: {
					sdk,
					processorUrl: options.processorUrl,
					sessionId: options.sessionId,
					environment: sdkOptions.environment,
					authToken: options.authToken,
					onComplete: options.onComplete || (() => {}),
					onError: options.onError || (() => {}),
				},
				supportedComponents: new Map([["card", CardBuilder]]),
			};
		}
	};

	/**
	 * Refresh the setup data
	 */
	public async refreshSetup(options: EnablerOptions): Promise<void> {
		this.setupData = CybersourcePaymentEnabler._Setup(options);
		await this.setupData;
	}

	/**
	 * Create a payment session
	 */
	public async createSession(returnUrl?: string): Promise<{
		sessionData: { id: string; context: string };
		paymentReference: string;
	}> {
		const { baseOptions } = await this.setupData;

		try {
			// Initialize the SDK with the current session data
			baseOptions.sdk.init({
				processorUrl: baseOptions.processorUrl,
				sessionId: baseOptions.sessionId,
			});

			return await baseOptions.sdk.createSession(
				returnUrl,
				baseOptions.authToken,
			);
		} catch (error) {
			if (error instanceof Error) {
				if (
					error.message.includes("Session Expired") ||
					error.message.includes("Session not active") ||
					error.message.includes("401") ||
					error.message.includes("invalid_token")
				) {
					let errorDetails: unknown = {};
					try {
						if (typeof error === "object" && error !== null) {
							errorDetails = error;
						} else if (
							typeof (error as unknown) === "object" &&
							error !== null &&
							"cause" in (error as object) &&
							typeof (error as { cause?: unknown }).cause === "object" &&
							(error as { cause?: unknown }).cause !== null
						) {
							errorDetails = (error as { cause?: unknown }).cause;
						}
					} catch (e) {
						// Ignore parse errors
					}

					// Notify the user that their session has expired
					const sessionError = new Error(
						"Your session has expired. Please refresh the page and try again.",
					);
					Object.assign(sessionError, {
						type: "session_expired",
						details: errorDetails,
					});
					baseOptions.onError(sessionError);
				}
			}

			throw error;
		}
	}

	async createComponentBuilder(
		type: string,
	): Promise<PaymentComponentBuilder | never> {
		const { baseOptions, supportedComponents } = await this.setupData;

		if (!supportedComponents.has(type)) {
			throw new Error(
				`Component type not supported: ${type}. Supported types: ${Array.from(
					supportedComponents.keys(),
				).join(", ")}`,
			);
		}

		const ComponentBuilderClass = supportedComponents.get(type);
		return new ComponentBuilderClass(baseOptions);
	}
}
