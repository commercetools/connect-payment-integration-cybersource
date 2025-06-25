import {
	type ComponentOptions,
	type PaymentComponent,
	type PaymentComponentBuilder,
	PaymentMethod,
} from "../../../payment-enabler/payment-enabler";
import { BaseComponent } from "../../base";
import type { BaseOptions } from "../../../payment-enabler/cybersource-payment-enabler.ts";
import type { CybersourcePayment } from "../../../cybersource-payment-s-d-k.ts";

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

export class CardBuilder implements PaymentComponentBuilder {
	public componentHasSubmit = true;

	constructor(private baseOptions: BaseOptions) {}

	build(config: ComponentOptions): PaymentComponent {
		return new Card(this.baseOptions, config);
	}
}

export class Card extends BaseComponent {
	private microformInstance: FlexMicroform | null = null;
	private captureContext = "";
	private isFlexLoaded = false;

	constructor(baseOptions: BaseOptions, componentOptions: ComponentOptions) {
		super(PaymentMethod.card, baseOptions, componentOptions);
	}

	async mount(selector: string) {
		const container = document.querySelector(selector);
		if (!container) {
			throw new Error(`Container with selector "${selector}" not found`);
		}

		container.innerHTML = `
      <div class="cybersource-microform-container">
        <form id="payment-form" class="space-y-4">
          <!-- Payment Details Section -->
          <div class="space-y-4">
            <h3 class="text-lg font-semibold text-gray-800">Payment Details</h3>
            <div>
              <label for="cardholderName" class="block text-sm font-medium text-gray-700 mb-1">
                Cardholder Name *
              </label>
              <input type="text" id="cardholderName" name="cardholderName" required 
                     class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                     placeholder="Enter cardholder name" autocomplete="cc-name">
            </div>
            <div>
              <label for="number-container" class="block text-sm font-medium text-gray-700 mb-1">
                Card Number *
              </label>
              <div class="relative">
                <div id="number-container" class="border border-gray-300 rounded-md px-3 py-2 min-h-[2.5rem] focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"></div>
                <div id="card-brand-icon" class="card-brand-icon hidden"></div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div>
                <label for="expMonth" class="block text-sm font-medium text-gray-700 mb-1">
                  Expiry Month *
                </label>
                <select id="expMonth" name="expMonth" required class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500" autocomplete="cc-exp-month">
                  <option value="">Month</option>
                  <option value="01">01</option>
                  <option value="02">02</option>
                  <option value="03">03</option>
                  <option value="04">04</option>
                  <option value="05">05</option>
                  <option value="06">06</option>
                  <option value="07">07</option>
                  <option value="08">08</option>
                  <option value="09">09</option>
                  <option value="10">10</option>
                  <option value="11">11</option>
                  <option value="12">12</option>
                </select>
              </div>
              <div>
                <label for="expYear" class="block text-sm font-medium text-gray-700 mb-1">
                  Expiry Year *
                </label>
                <select id="expYear" name="expYear" required class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500" autocomplete="cc-exp-year">
                  <option value="">Year</option>
                  <option value="2024">2024</option>
                  <option value="2025">2025</option>
                  <option value="2026">2026</option>
                  <option value="2027">2027</option>
                  <option value="2028">2028</option>
                  <option value="2029">2029</option>
                  <option value="2030">2030</option>
                  <option value="2031">2031</option>
                  <option value="2032">2032</option>
                  <option value="2033">2033</option>
                  <option value="2034">2034</option>
                </select>
              </div>
              <div>
                <label for="securityCode-container" id="security-code-label" class="block text-sm font-medium text-gray-700 mb-1 security-code-label">
                  CVV *
                </label>
                <div id="securityCode-container" class="border border-gray-300 rounded-md px-3 py-2 min-h-[2.5rem] focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"></div>
              </div>
            </div>
          </div>
        </form>
        <div id="errors-output" class="text-red-600 mt-2 text-sm" role="alert"></div>
        <input type="hidden" id="flexresponse" name="flexresponse">
      </div>
    `;

		await this.initializeMicroform();
	}

	private async initializeMicroform() {
		try {
			const captureContextData = await this.sdk.getCaptureContext({
				processorUrl: this.processorUrl,
				sessionId: this.sessionId,
				totalAmount: this.getAmount(),
				currency: this.getCurrency(),
				country: this.getCountry(),
			});

			this.captureContext = captureContextData.captureContext;

			await this.loadFlexSdk(
				captureContextData.clientLibrary,
				captureContextData.clientLibraryIntegrity,
			);

			this.setupMicroform();
		} catch (error) {
			console.error("Error initializing microform:", error);
			this.showError("Failed to initialize payment form. Please try again.");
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
				"background-color": "transparent",
				"line-height": "1.5",
			},
			"::placeholder": {
				color: "#9ca3af",
				opacity: "1",
			},
			":focus": {
				color: "#2563eb",
				outline: "none",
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

			numberField.on("focus", () => {
				this.highlightSecurityCodeLabel(false);
			});

			securityCodeField.on("focus", () => {
				this.highlightSecurityCodeLabel(true);
			});

			securityCodeField.on("blur", () => {
				this.highlightSecurityCodeLabel(false);
			});

			console.log("Microform initialized successfully with event listeners");
		} catch (error) {
			console.error("Error setting up microform:", error);
			this.showError("Failed to setup payment form.");
		}
	}

	async submit() {
		if (!this.microformInstance) {
			console.error("Microform instance not found");
			this.showError(
				"Payment form not initialized. Please refresh and try again.",
			);
			return;
		}

		const validationErrors = this.validateForm();
		if (validationErrors.length > 0) {
			console.error("Validation errors:", validationErrors);
			this.showError(validationErrors.join(" "));
			return;
		}

		const expMonth = (document.querySelector("#expMonth") as HTMLSelectElement)
			?.value;
		const expYear = (document.querySelector("#expYear") as HTMLSelectElement)
			?.value;

		try {
			const isActiveSession = await this.sdk.isSessionActive?.(
				this.processorUrl,
				this.sessionId,
			);

			if (isActiveSession === false) {
				this.onError?.({
					type: "session_expired",
					message:
						"Your session has expired. Please refresh the page and try again.",
				});
				return;
			}

			await this.createTokenAndProcessPayment(expMonth, expYear);
		} catch (error) {
			console.error("Unexpected error during payment:", error);
			this.onError?.({
				message: "An unexpected error occurred. Please try again.",
			});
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
						console.error("Token creation error:", err);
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

						console.log("Token created successfully:", token);

						// Collect billing and shipping information from the test form
						const billTo = this.collectBillingInfo();
						const shipTo = this.collectShippingInfo();

						console.log("Collected billing info:", billTo);
						console.log("Collected shipping info:", shipTo);

						const paymentDetails: CybersourcePayment = {
							processorUrl: this.processorUrl,
							sessionId: this.sessionId,
							transientToken: token,
							captureContentToken: token,
						};

						// Add billing info if provided
						if (billTo && Object.keys(billTo).length > 0) {
							paymentDetails.billTo = billTo;
						}

						// Add shipping info if provided
						if (shipTo && Object.keys(shipTo).length > 0) {
							paymentDetails.shipTo = shipTo;
						}

						const response =
							await this.sdk.actionProcessPayment(paymentDetails);

						console.log("Payment processed successfully:", response);

						if (response?.paymentReference) {
							this.onComplete?.({
								isSuccess: true,
								paymentReference: response.paymentReference,
							});
						} else {
							this.onComplete?.({ isSuccess: false });
						}

						resolve();
					} catch (processError) {
						console.error("Payment processing error:", processError);
						this.onError?.({
							message: "Payment processing failed. Please try again.",
						});
						reject(processError);
					}
				},
			);
		});
	}

	private showError(message: string) {
		const errorOutput = document.querySelector("#errors-output");
		if (errorOutput) {
			errorOutput.textContent = message;
		}
	}

	private getAmount(): string {
		if (this.componentOptions && "amount" in this.componentOptions) {
			return this.componentOptions.amount as string;
		}
		return "100.00"; // Fallback default
	}

	private getCurrency(): string {
		if (this.componentOptions && "currency" in this.componentOptions) {
			return this.componentOptions.currency as string;
		}
		return "USD"; // Fallback default
	}

	private getCountry(): string {
		if (this.componentOptions && "country" in this.componentOptions) {
			return this.componentOptions.country as string;
		}
		return "US";
	}

	showValidation() {
		console.log("Validation handled by CyberSource SDK");
	}

	isValid() {
		return true;
	}

	getState() {
		return {
			card: {
				endDigits: "",
				brand: "",
				expiryDate: "",
			},
		};
	}

	isAvailable() {
		return Promise.resolve(true);
	}

	private handleCardDetection(data: CardDetection) {
		const cardBrandIcon = document.querySelector("#card-brand-icon");
		const securityCodeLabel = document.querySelector("#security-code-label");

		if (!data || !data.card || data.card.length === 0) {
			if (cardBrandIcon) {
				cardBrandIcon.className = "card-brand-icon hidden";
			}
			if (securityCodeLabel) {
				securityCodeLabel.textContent = "CVV *";
			}
			return;
		}

		const detectedCard = data.card[0];

		if (cardBrandIcon) {
			const brandClass = this.mapCardBrandToClass(detectedCard.name);
			cardBrandIcon.className = `card-brand-icon ${brandClass}`;
		}

		if (securityCodeLabel) {
			const securityCodeName = detectedCard.securityCode?.name || "CVV";
			securityCodeLabel.textContent = `${securityCodeName} *`;
		}

		console.log("Card detected:", detectedCard.brandedName, detectedCard);
	}

	private handleAutocomplete(data: AutocompleteData) {
		console.log("Autocomplete data received:", data);

		if (data.name) {
			const cardholderNameField = document.querySelector(
				"#cardholderName",
			) as HTMLInputElement;
			if (cardholderNameField && !cardholderNameField.value) {
				cardholderNameField.value = data.name;
				console.log("Autocomplete: Updated cardholder name");
			}
		}

		if (data.expirationMonth) {
			const expMonthField = document.querySelector(
				"#expMonth",
			) as HTMLSelectElement;
			if (expMonthField && !expMonthField.value) {
				const month = data.expirationMonth.padStart(2, "0");
				expMonthField.value = month;
				console.log("Autocomplete: Updated expiration month");
			}
		}

		if (data.expirationYear) {
			const expYearField = document.querySelector(
				"#expYear",
			) as HTMLSelectElement;
			if (expYearField && !expYearField.value) {
				expYearField.value = data.expirationYear;
				console.log("Autocomplete: Updated expiration year");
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
				securityCodeLabel.classList.add("highlighted");
			} else {
				securityCodeLabel.classList.remove("highlighted");
			}
		}
	}

	/**
	 * Collect billing information from the test form
	 */
	private collectBillingInfo(): Record<string, string> {
		const billTo: Record<string, string> = {};

		const billingFields = [
			"firstName",
			"lastName",
			"address1",
			"address2",
			"locality",
			"administrativeArea",
			"postalCode",
			"country",
			"phoneNumber",
			"email",
		];

		for (const field of billingFields) {
			const element = document.getElementById(`billTo_${field}`) as
				| HTMLInputElement
				| HTMLSelectElement;
			if (element?.value?.trim()) {
				billTo[field] = element.value.trim();
			}
		}

		return billTo;
	}

	/**
	 * Collect shipping information from the test form
	 */
	private collectShippingInfo(): Record<string, string> {
		const shipTo: Record<string, string> = {};

		const shippingFields = [
			"firstName",
			"lastName",
			"address1",
			"address2",
			"locality",
			"administrativeArea",
			"postalCode",
			"country",
			"phoneNumber",
		];

		for (const field of shippingFields) {
			const element = document.getElementById(`shipTo_${field}`) as
				| HTMLInputElement
				| HTMLSelectElement;
			if (element?.value?.trim()) {
				shipTo[field] = element.value.trim();
			}
		}

		return shipTo;
	}
}
