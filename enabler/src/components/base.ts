import type { CybersourcePaymentSDK } from "../cybersource-payment-s-d-k.ts";
import type {
	ComponentOptions,
	PaymentComponent,
	PaymentMethod,
	PaymentResult,
} from "../payment-enabler/payment-enabler";
import type { BaseOptions } from "../payment-enabler/cybersource-payment-enabler.ts";

export type ElementOptions = {
	paymentMethod: PaymentMethod;
};

/**
 * Base Web Component
 */
export abstract class BaseComponent implements PaymentComponent {
	protected paymentMethod: ElementOptions["paymentMethod"];
	protected sdk: CybersourcePaymentSDK;
	protected processorUrl: BaseOptions["processorUrl"];
	protected sessionId: BaseOptions["sessionId"];
	protected environment: BaseOptions["environment"];
	protected onComplete: (result: PaymentResult) => void;
	protected onError: (
		error?: Error | { message: string; type?: string },
	) => void;
	protected componentOptions: ComponentOptions;

	constructor(
		paymentMethod: PaymentMethod,
		baseOptions: BaseOptions,
		componentOptions: ComponentOptions,
	) {
		this.paymentMethod = paymentMethod;
		this.sdk = baseOptions.sdk;
		this.processorUrl = baseOptions.processorUrl;
		this.sessionId = baseOptions.sessionId;
		this.environment = baseOptions.environment;
		this.onComplete = baseOptions.onComplete;
		this.onError = baseOptions.onError;
		this.componentOptions = componentOptions;

		// Initialize the SDK with processorUrl and sessionId
		this.sdk.init({
			processorUrl: this.processorUrl,
			sessionId: this.sessionId,
		});
	}

	abstract submit(): void;

	abstract mount(selector: string): void;

	showValidation?(): void;
	isValid?(): boolean;
	getState?(): {
		card?: {
			endDigits?: string;
			brand?: string;
			expiryDate?: string;
		};
	};
	isAvailable?(): Promise<boolean>;
}
