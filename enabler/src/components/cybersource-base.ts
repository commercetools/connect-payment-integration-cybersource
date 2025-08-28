import type { CybersourcePaymentSDK } from "../cybersource-payment-s-d-k.ts";
import type {
	ComponentOptions,
	PaymentComponent,
	PaymentComponentBuilder,
	PaymentMethod,
	PaymentResult,
} from "../payment-enabler/payment-enabler";
import type { BaseOptions } from "../payment-enabler/cybersource-payment-enabler.ts";
import commonStyles from '../style/style.module.scss';

export abstract class CybersourceBaseComponentBuilder implements PaymentComponentBuilder {
	public componentHasSubmit = true;

	protected baseOptions: BaseOptions;

	constructor(baseOptions: BaseOptions) {
		this.baseOptions = baseOptions;
	}

	abstract build(config: ComponentOptions): PaymentComponent;
}

export abstract class DefaultCybersourceComponent implements PaymentComponent {
	protected sdk: CybersourcePaymentSDK;
	protected processorUrl: string;
	protected sessionId: string;
	protected environment: string;
	protected authToken?: string;
	protected onComplete: (result: PaymentResult) => void;
	protected onError: (error?: Error | { message: string; type?: string }) => void;
	protected componentOptions: ComponentOptions;
	protected paymentMethod: PaymentMethod;
	protected isLoading = false;

	constructor(opts: {
		paymentMethod: PaymentMethod;
		sdk: CybersourcePaymentSDK;
		processorUrl: string;
		sessionId: string;
		environment: string;
		authToken?: string;
		onComplete: (result: PaymentResult) => void;
		onError: (error?: Error | { message: string; type?: string }) => void;
		componentOptions: ComponentOptions;
	}) {
		this.paymentMethod = opts.paymentMethod;
		this.sdk = opts.sdk;
		this.processorUrl = opts.processorUrl;
		this.sessionId = opts.sessionId;
		this.environment = opts.environment;
		this.authToken = opts.authToken;
		this.onComplete = opts.onComplete;
		this.onError = opts.onError;
		this.componentOptions = opts.componentOptions;

		this.sdk.init({
			processorUrl: this.processorUrl,
			sessionId: this.sessionId,
		});
	}

	abstract init(): void;

	abstract submit(): void;

	abstract mount(selector: string): void;

	showValidation?(): void;

	isValid?(): boolean;

	getState?(): {
		card?: {
			brand?: string;
			expiryDate?: string;
		};
	};

	async isAvailable(): Promise<boolean> {
		try {
			if (!this.sdk || !this.sessionId) {
				console.log(`${this.paymentMethod} is not available - missing SDK or session`);
				return false;
			}

			const isActive = await this.sdk.isSessionActive?.();
			if (isActive === false) {
				console.log(`${this.paymentMethod} is not available - session expired`);
				return false;
			}

			if (this.paymentMethod === 'card') {
				try {
					await this.sdk.getCaptureContext();
					return true;
				} catch (e) {
					console.log(`${this.paymentMethod} is not available - cannot get capture context`, e);
					return false;
				}
			}

			return true;
		} catch (e) {
			console.log(`${this.paymentMethod} is not available`, e);
			return false;
		}
	}

	protected showError(message: string, selector = "#errors-output") {
		const errorOutput = document.querySelector(selector);
		if (errorOutput) {
			errorOutput.textContent = message;
		}
	}

	protected clearError(selector = "#errors-output") {
		const errorOutput = document.querySelector(selector);
		if (errorOutput) {
			errorOutput.textContent = "";
		}
	}

	protected showLoading(show: boolean, selector = "#loading-state") {
		const loadingElement = document.querySelector(selector);
		if (loadingElement && loadingElement.classList) {
			if (show) {
				loadingElement.classList.remove(commonStyles.hidden);
			} else {
				loadingElement.classList.add(commonStyles.hidden);
			}
		}
		this.isLoading = show;
	}

	protected setLoadingState(loading: boolean) {
		this.isLoading = loading;
		this.showLoading(loading);
	}
}