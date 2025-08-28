import {
	type ComponentOptions,
	type PaymentComponent,
	PaymentMethod,
} from "../../../payment-enabler/payment-enabler";
import {
	CybersourceBaseComponentBuilder,
	DefaultCybersourceComponent,
} from "../../cybersource-base";
import type { CybersourcePayment } from "../../../cybersource-payment-s-d-k.ts";
import { getCardFormTemplate } from "./card-template";
import { getShimmerTemplate, getErrorTemplate } from "../../shimmer-template";
import cardStyles from "./card.module.scss";
import styles from '../../../style/style.module.scss';

interface CardDetection {
	card?: Array<{
		name: string;
		brandedName: string;
		cybsCardType: string;
		securityCode: {
			name: string;
			length: number;
		};
		valid: boolean;
		couldBeValid: boolean;
	}>;
	empty: boolean;
	valid: boolean;
	couldBeValid: boolean;
}

interface AutocompleteData {
	name?: string;
	expirationMonth?: string;
	expirationYear?: string;
}

interface FlexField {
	load(selector: string): void;
	on(
		event: string,
		callback: (data?: CardDetection | AutocompleteData) => void,
	): void;
}

interface FlexMicroform {
	createField(type: string, options: { placeholder?: string }): FlexField;
	createToken(
		options: { expirationMonth: string; expirationYear: string },
		callback: (err: Error | null, token: string | null) => void,
	): void;
}

interface FlexInstance {
	microform(
		type: string,
		options: { styles?: Record<string, Record<string, string>> },
	): FlexMicroform;
}

interface FlexConstructor {
	new (captureContext: string): FlexInstance;
}

declare global {
	interface Window {
		Flex: FlexConstructor;
	}
}

export class CardBuilder extends CybersourceBaseComponentBuilder {
	build(config: ComponentOptions): PaymentComponent {
		const cardComponent = new Card({
			paymentMethod: PaymentMethod.card,
			sdk: this.baseOptions.sdk,
			processorUrl: this.baseOptions.processorUrl,
			sessionId: this.baseOptions.sessionId,
			environment: this.baseOptions.environment,
			authToken: this.baseOptions.authToken,
			onComplete: this.baseOptions.onComplete,
			onError: this.baseOptions.onError,
			componentOptions: config,
		});
		cardComponent.init();
		return cardComponent;
	}
}

export class Card extends DefaultCybersourceComponent {
	private microformInstance: FlexMicroform | null = null;
	private captureContext = "";
	private paymentReference = "";
	private isFlexLoaded = false;
	
	private cardBrand = "";
	private flexFieldsValid: { number: boolean; securityCode: boolean } = {
		number: false,
		securityCode: false,
	};

	init(): void {}

	async mount(selector: string) {
		const container = document.querySelector(selector);
		if (!container) {
			throw new Error(`Container with selector "${selector}" not found`);
		}

		container.innerHTML = `
			<div id="loading-state" class="${styles.hidden}">
				${getShimmerTemplate()}
			</div>
			<div id="error-state" class="${styles.hidden}"></div>
			<div id="card-form-container">
				${getCardFormTemplate()}
			</div>
		`;

		await this.initializeMicroform();
	}

	private async initializeMicroform() {
		try {
			// Show loading state
			this.setLoadingState(true);
			this.hideFormContainer();
			this.clearError();

			const captureContextData = await this.sdk.getCaptureContext();

			this.captureContext = captureContextData.captureContext;
			this.paymentReference = captureContextData.paymentReference || "";

			await this.loadFlexSdk(
				captureContextData.clientLibrary,
				captureContextData.clientLibraryIntegrity,
			);

			this.setupMicroform();
			
			// Hide loading state and show form
			this.setLoadingState(false);
			this.showFormContainer();
		} catch (error) {
			// Hide loading state and show error
			this.setLoadingState(false);
			this.hideFormContainer();
			
			// Display specific error message based on error type
			let errorMessage = "Failed to initialize payment form. Please try again.";
			if (error instanceof Error) {
				if (error.message.includes("Session expired") || error.message.includes("session")) {
					errorMessage = "Your session has expired. Please refresh the page to continue.";
				} else if (error.message.includes("network") || error.message.includes("fetch")) {
					errorMessage = "Network error occurred. Please check your connection and try again.";
				} else if (error.message.includes("SDK not initialized")) {
					errorMessage = "Payment system initialization failed. Please refresh the page.";
				}
			}
			
			this.showError(errorMessage);
			this.showCaptureContextError(error);
		}
	}

	private loadFlexSdk(
		clientLibrary: string,
		integrity?: string,
	): Promise<void> {
		return new Promise((resolve, reject) => {
			if (window.Flex && this.isFlexLoaded) {
				resolve();
				return;
			}

			const script = document.createElement("script");
			script.src = clientLibrary;
			if (integrity) {
				script.integrity = integrity;
				script.crossOrigin = "anonymous";
			}

			script.onload = () => {
				this.isFlexLoaded = true;
				resolve();
			};

			script.onerror = () => {
				reject(new Error("Failed to load the Flex Microform SDK."));
			};

			document.head.appendChild(script);
		});
	}

	private setupMicroform() {
		if (!window.Flex) {
			this.showError("Microform SDK not loaded.");
			return;
		}

		const myStyles = {
			input: {
				"font-size": "1rem",
				color: "#495057",
				"font-family": "system-ui, -apple-system, sans-serif",
				"line-height": "1.5",
			},
			"::placeholder": {
				color: "#9ca3af",
				opacity: "1",
			},
			":focus": {
				color: "#2563eb",
			},
			":hover": {
				color: "#374151",
			},
			":disabled": {
				cursor: "not-allowed",
				opacity: "0.5",
			},
			valid: {
				color: "#16a34a",
			},
			invalid: {
				color: "#dc2626",
			},
		};

		try {
			const flex = new window.Flex(this.captureContext);
			this.microformInstance = flex.microform("card", { styles: myStyles });

			const numberField = this.microformInstance.createField("number", {
				placeholder: "1234 5678 9012 3456",
			});
			numberField.load("#number-container");

			numberField.on("change", (data) => {
				this.handleCardDetection(data as CardDetection);
			});

			numberField.on("autocomplete", (data) => {
				this.handleAutocomplete(data as AutocompleteData);
			});

			const securityCodeField = this.microformInstance.createField(
				"securityCode",
				{
					placeholder: "•••",
				},
			);
			securityCodeField.load("#securityCode-container");

			securityCodeField.on("change", (data) => {
				const validationData = data as CardDetection;
				this.flexFieldsValid.securityCode = validationData?.valid || false;
			});

			numberField.on("focus", () => {
				this.highlightSecurityCodeLabel(false);
			});

			securityCodeField.on("focus", () => {
				this.highlightSecurityCodeLabel(true);
			});

			securityCodeField.on("blur", () => {
				this.highlightSecurityCodeLabel(false);
			});

			const expMonthField = document.querySelector("#expMonth") as HTMLSelectElement;
			const expYearField = document.querySelector("#expYear") as HTMLSelectElement;
			
			if (expMonthField) {
				expMonthField.addEventListener("change", () => {
					if (expMonthField.value) {
						expMonthField.classList.remove(styles.error);
					}
				});
			}
			
			if (expYearField) {
				expYearField.addEventListener("change", () => {
					if (expYearField.value) {
						expYearField.classList.remove(styles.error);
					}
				});
			}

			const cardholderNameField = document.querySelector("#cardholderName") as HTMLInputElement;
			if (cardholderNameField) {
				cardholderNameField.addEventListener("input", () => {
					if (cardholderNameField.value) {
						cardholderNameField.classList.remove(styles.error);
					}
				});
			}
		} catch (error) {
			this.showError("Failed to setup payment form.");
		}
	}

	async submit() {
		if (!this.microformInstance) {
			this.showError(
				"Payment form not initialized. Please refresh and try again.",
			);
			return;
		}

		const validationErrors = this.validateForm();
		if (validationErrors.length > 0) {
			this.showError(validationErrors.join(" "));
			return;
		}

		const expMonth = (document.querySelector("#expMonth") as HTMLSelectElement)
			?.value;
		const expYear = (document.querySelector("#expYear") as HTMLSelectElement)
			?.value;

		try {
			const isActiveSession = await this.sdk.isSessionActive?.();

			if (isActiveSession === false) {
				const error: Error = new Error("Session expired");
				this.onError?.(error);
				return;
			}

			await this.createTokenAndProcessPayment(expMonth, expYear);
		} catch (error) {
			this.onError?.(error);
		}
	}

	private validateForm(): string[] {
		const errors: string[] = [];

		const cardholderName = (
			document.querySelector("#cardholderName") as HTMLInputElement
		)?.value?.trim();
		const expMonth = (document.querySelector("#expMonth") as HTMLSelectElement)
			?.value;
		const expYear = (document.querySelector("#expYear") as HTMLSelectElement)
			?.value;

		if (!cardholderName) errors.push("Cardholder name is required.");
		if (!expMonth) errors.push("Expiry month is required.");
		if (!expYear) errors.push("Expiry year is required.");

		return errors;
	}

	private createTokenAndProcessPayment(
		expMonth: string,
		expYear: string,
	): Promise<void> {
		return new Promise((resolve, reject) => {
			if (!this.microformInstance) {
				reject(new Error("Microform not initialized"));
				return;
			}

			const options = {
				expirationMonth: expMonth,
				expirationYear: expYear,
			};

			this.microformInstance.createToken(
				options,
				async (err: Error | null, token: string | null) => {
					if (err) {
						this.showError(
							err.message || "Failed to process payment information.",
						);
						reject(err);
						return;
					}

					if (!token) {
						const error = new Error("Token creation failed");
						this.showError("Failed to process payment information.");
						reject(error);
						return;
					}

					try {
						const flexResponseElement = document.querySelector(
							"#flexresponse",
						) as HTMLInputElement;
						if (flexResponseElement) {
							flexResponseElement.value = JSON.stringify(token);
						}

						const paymentDetails: CybersourcePayment = {
							transientToken: token,
							captureContentToken: token,
							paymentReference: this.paymentReference,
						};

						const response =
							await this.sdk.actionProcessPayment(paymentDetails);


						console.log(response);

						if (response?.payment?.id) {
							this.onComplete?.({
								isSuccess: true,
								paymentReference: response.payment.id,  
							});
						} else {
							this.onComplete?.({ isSuccess: false });
						}

						resolve();
					} catch (processError) {
						this.onError?.(processError);
						reject(processError);
					}
				},
			);
		});
	}



	showValidation() {
		const validationErrors = this.validateForm();
		if (validationErrors.length > 0) {
			this.showError(validationErrors.join(" "));
		}

		const fields = ["cardholderName", "expMonth", "expYear"];
		fields.forEach((fieldId) => {
			const field = document.querySelector(`#${fieldId}`) as HTMLInputElement | HTMLSelectElement;
			if (field && !field.value) {
				field.classList.add(styles.error);
			}
		});

		if (!this.flexFieldsValid.number) {
			const numberContainer = document.querySelector("#number-container");
			if (numberContainer) {
				numberContainer.classList.add(styles.error);
			}
		}

		if (!this.flexFieldsValid.securityCode) {
			const securityCodeContainer = document.querySelector("#securityCode-container");
			if (securityCodeContainer) {
				securityCodeContainer.classList.add(styles.error);
			}
		}
	}

	isValid() {
		const flexFieldsValid = this.flexFieldsValid.number && this.flexFieldsValid.securityCode;
		const formFieldsValid = this.validateForm().length === 0;
		
		return flexFieldsValid && formFieldsValid;
	}

	getState() {
		const expMonth = (document.querySelector("#expMonth") as HTMLSelectElement)?.value;
		const expYear = (document.querySelector("#expYear") as HTMLSelectElement)?.value;
		
		return {
			card: {
				brand: this.cardBrand,
				expiryDate: expMonth && expYear ? `${expMonth}/${expYear}` : "",
			},
		};
	}

	private handleCardDetection(data: CardDetection) {
		const cardBrandIcon = document.querySelector("#card-brand-icon");
		const securityCodeLabel = document.querySelector("#security-code-label");

		this.flexFieldsValid.number = data?.valid || false;

		if (!data || !data.card || data.card.length === 0) {
			this.cardBrand = "";
			
			if (cardBrandIcon) {
				cardBrandIcon.className = `${cardStyles['card-brand-icon']} ${cardStyles.hidden}`;
			}
			if (securityCodeLabel) {
				securityCodeLabel.textContent = "CVV *";
			}
			return;
		}

		const detectedCard = data.card[0];
		this.cardBrand = detectedCard.name || "";
		
		if (cardBrandIcon) {
			const brandClass = this.mapCardBrandToClass(detectedCard.name);
			cardBrandIcon.className = `${cardStyles['card-brand-icon']} ${brandClass}`;
		}

		if (securityCodeLabel) {
			const securityCodeName = detectedCard.securityCode?.name || "CVV";
			securityCodeLabel.textContent = `${securityCodeName} *`;
		}
	}

	private handleAutocomplete(data: AutocompleteData) {
		if (data.name) {
			const cardholderNameField = document.querySelector(
				"#cardholderName",
			) as HTMLInputElement;
			if (cardholderNameField && !cardholderNameField.value) {
				cardholderNameField.value = data.name;
			}
		}

		if (data.expirationMonth) {
			const expMonthField = document.querySelector(
				"#expMonth",
			) as HTMLSelectElement;
			if (expMonthField && !expMonthField.value) {
				const month = data.expirationMonth.padStart(2, "0");
				expMonthField.value = month;
			}
		}

		if (data.expirationYear) {
			const expYearField = document.querySelector(
				"#expYear",
			) as HTMLSelectElement;
			if (expYearField && !expYearField.value) {
				expYearField.value = data.expirationYear;
			}
		}
	}

	private mapCardBrandToClass(cardName: string): string {
		const brandMap: Record<string, string> = {
			visa: "visa",
			mastercard: "mastercard",
			"american express": "amex",
			amex: "amex",
			discover: "discover",
		};

		return brandMap[cardName.toLowerCase()] || "";
	}

	private highlightSecurityCodeLabel(highlight: boolean) {
		const securityCodeLabel = document.querySelector("#security-code-label");
		if (securityCodeLabel) {
			if (highlight) {
				securityCodeLabel.classList.add(cardStyles.highlighted);
			} else {
				securityCodeLabel.classList.remove(cardStyles.highlighted);
			}
		}
	}

	private hideFormContainer() {
		const formContainer = document.querySelector("#card-form-container");
		if (formContainer && formContainer.classList) {
			formContainer.classList.add(styles.hidden);
		}
	}

	private showFormContainer() {
		const formContainer = document.querySelector("#card-form-container");
		if (formContainer && formContainer.classList) {
			formContainer.classList.remove(styles.hidden);
		}
	}

	private showCaptureContextError(error: unknown) {
		const errorContainer = document.querySelector("#error-state");
		if (errorContainer) {
			let errorMessage = "We couldn't load the payment method. Please refresh the page and try again.";
			
			// Check for specific error types
			if (error instanceof Error) {
				if (error.message.includes("Session expired") || error.message.includes("session")) {
					errorMessage = "Your session has expired. Please refresh the page to continue.";
				} else if (error.message.includes("network") || error.message.includes("fetch")) {
					errorMessage = "Network error occurred. Please check your connection and try again.";
				} else if (error.message.includes("SDK not initialized")) {
					errorMessage = "Payment system initialization failed. Please refresh the page.";
				}
			}
			
			errorContainer.innerHTML = getErrorTemplate(errorMessage);
			if (errorContainer.classList) {
				errorContainer.classList.remove(styles.hidden);
			}
		}
	}

}
