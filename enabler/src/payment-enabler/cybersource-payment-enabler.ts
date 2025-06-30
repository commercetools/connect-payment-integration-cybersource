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
