import {Payment} from "@commercetools/platform-sdk";

export interface CybersourcePaymentSDKOptions {
	environment: string;
	authToken?: string;
	processorUrl?: string;
	sessionId?: string;
}

export interface CybersourcePayment {
	transientToken: string;
	captureContentToken: string;
	paymentReference?: string;
}

export interface InitialCaptureContextRequest {
	totalAmount: string;
	currency: string;
	country: string;
}

export class CybersourcePaymentSDK {
	environment: string;
	authToken?: string;
	private processorUrl?: string;
	private sessionId?: string;

	/**
	 * Creates an instance of CybersourcePaymentSDK.
	 * @param options - The options for initializing the SDK.
	 */
	constructor(options: CybersourcePaymentSDKOptions) {
		this.environment = options.environment;
		this.authToken = options.authToken;
		this.processorUrl = options.processorUrl;
		this.sessionId = options.sessionId;
	}

	/**
	 * Initializes the SDK with the specified options.
	 * @param opts - The options for initializing the SDK.
	 */
	init(opts: { processorUrl: string; sessionId: string }) {
		this.processorUrl = opts.processorUrl;
		this.sessionId = opts.sessionId;
	}

	/**
	 * Set authorization token
	 * @param token The authorization token
	 */
	setAuthToken(token: string) {
		this.authToken = token;
	}

	/**
	 * Retrieve supported payment components from the processor
	 * @param authToken Optional token to override the instance token
	 */
	async getSupportedPaymentComponents(authToken?: string): Promise<{
		dropins: Array<{ type: string }>;
		components: Array<{ type: string; subtypes?: string[] }>;
	}> {
		if (!this.processorUrl || !this.sessionId) {
			throw new Error(
				"SDK not initialized. Call init() first with processorUrl and sessionId.",
			);
		}

		try {
			const headers = this.getHeaders(this.sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(
				`${this.processorUrl}/operations/payment-components`,
				{
					method: "GET",
					headers,
				},
			);

			if (!response.ok) {
				throw new Error(
					`Failed to fetch payment components: ${response.statusText}`,
				);
			}

			return await response.json();
		} catch (error) {
			console.error("Error fetching payment components:", error);

			return {
				dropins: [{ type: "embedded" }],
				components: [{ type: "card" }],
			};
		}
	}

	/**
	 * Create a payment session with Cybersource
	 * @param returnUrl The return URL after payment completion
	 * @param authToken Optional token to override the instance token
	 */
	async createSession(
		returnUrl?: string,
		authToken?: string,
	): Promise<{
		sessionData: {
			id: string;
			context: string;
		};
		paymentReference: string;
	}> {
		if (!this.processorUrl || !this.sessionId) {
			throw new Error(
				"SDK not initialized. Call init() first with processorUrl and sessionId.",
			);
		}

		try {
			const headers = this.getHeaders(this.sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(`${this.processorUrl}/operations/sessions`, {
				method: "POST",
				headers,
				body: JSON.stringify({
					returnUrl,
				}),
			});

			if (response.status === 401) {
				const responseData = await response.json();

				class SessionExpiredError extends Error {
					status: number;
					expiredAt?: string;
					details: unknown;
					constructor(
						message: string,
						status: number,
						expiredAt?: string,
						details?: unknown,
					) {
						super(message);
						this.status = status;
						this.expiredAt = expiredAt;
						this.details = details;
					}
				}

				const error = new SessionExpiredError(
					responseData.message || "Session expired",
					401,
					responseData.expiredAt,
					responseData,
				);

				console.error("Session expired:", responseData);
				throw error;
			}

			if (response.status === 404) {
				const responseData = await response.json();
				class NotFoundError extends Error {
					status: number;
					details: unknown;
					constructor(message: string, status: number, details?: unknown) {
						super(message);
						this.status = status;
						this.details = details;
					}
				}
				const error = new NotFoundError(
					responseData.message || "Cart not found",
					404,
					responseData,
				);

				console.error("Cart not found:", responseData);
				throw error;
			}

			const responseText = await response.text();

			if (!response.ok) {
				throw new Error(
					`Failed to create payment session: ${response.statusText}`,
				);
			}

			let jsonResponse: {
				sessionData: {
					id: string;
					context: string;
				};
				paymentReference: string;
			};
			try {
				jsonResponse = JSON.parse(responseText);
			} catch (e) {
				console.error("Failed to parse JSON response:", e);
				throw new Error("Invalid response format from server");
			}

			return jsonResponse;
		} catch (error) {
			console.error("Error creating payment session:", error);
			throw error;
		}
	}

	/**
	 * Check if the session is active
	 * @param authToken Optional token to override the instance token
	 */
	async isSessionActive(authToken?: string): Promise<boolean> {
		if (!this.processorUrl || !this.sessionId) {
			throw new Error(
				"SDK not initialized. Call init() first with processorUrl and sessionId.",
			);
		}

		try {
			const headers = this.getHeaders(this.sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(`${this.processorUrl}/operations/config`, {
				method: "GET",
				headers,
			});

			return response.ok;
		} catch (error) {
			console.error("Error checking session status:", error);
			return false;
		}
	}

	/**
	 * Get capture context from Cybersource
	 * @param request
	 */
	async getCaptureContext(): Promise<{
		clientLibrary: string;
		clientLibraryIntegrity: string;
		captureContext: string;
		paymentReference?: string;
	}> {
		if (!this.processorUrl || !this.sessionId) {
			throw new Error(
				"SDK not initialized. Call init() first with processorUrl and sessionId.",
			);
		}

		try {
			const headers = this.getHeaders(this.sessionId);
			headers["Content-Type"] = "application/json";

			const response = await fetch(`${this.processorUrl}/capture_context`, {
				method: "POST",
				headers,
				body: JSON.stringify({}),
			});

			if (!response.ok) {
				const errorText = await response.text().catch(() => response.statusText);
				const errorMessage = `Failed to get capture context: ${response.status} ${errorText}`;
				
				if (response.status === 401 || response.status === 403) {
					throw new Error("Session expired or unauthorized. Please refresh the page.");
				} else if (response.status >= 500) {
					throw new Error("Payment service temporarily unavailable. Please try again later.");
				} else {
					throw new Error(errorMessage);
				}
			}

			const responseData = await response.json();

			if (!responseData?.captureContext) {
				throw new Error("Invalid capture context response: missing capture context data");
			}

			const captureContext = responseData.captureContext;
			const paymentReference = responseData.paymentReference;

			// Validate JWT structure
			const jwtParts = captureContext.split(".");
			if (jwtParts.length !== 3) {
				throw new Error("Invalid capture context format");
			}

			const payloadBase64 = jwtParts[1];
			let payload;
			try {
				payload = JSON.parse(atob(payloadBase64));
			} catch (e) {
				throw new Error("Failed to parse capture context data");
			}

			if (!payload?.ctx?.[0]?.data) {
				throw new Error("Invalid capture context structure");
			}

			const ctx = payload.ctx[0].data;

			if (!ctx.clientLibrary) {
				throw new Error("Missing client library URL in capture context");
			}

			return {
				clientLibrary: ctx.clientLibrary,
				clientLibraryIntegrity: ctx.clientLibraryIntegrity || "",
				captureContext,
				paymentReference,
			};
		} catch (error) {
			// Enhance error with more context
			if (error instanceof TypeError && error.message.includes("fetch")) {
				console.error("Network error getting capture context:", error);
				throw new Error("Network error: Unable to connect to payment service. Please check your internet connection.");
			}
			
			console.error("Error getting capture context:", error);
			throw error;
		}
	}

	async actionProcessPayment(paymentDetails: CybersourcePayment): Promise<{payment: Payment & {pspReference?: string}}> {
		if (!this.processorUrl || !this.sessionId) {
			throw new Error(
				"SDK not initialized. Call init() first with processorUrl and sessionId.",
			);
		}

		try {
			const { transientToken, captureContentToken, paymentReference } = paymentDetails;
			const headers = this.getHeaders(this.sessionId);

			const requestBody = {
				transientToken,
				captureContentToken,
				paymentReference,
			};

			const response = await fetch(`${this.processorUrl}/authorize`, {
				method: "POST",
				headers,
				body: JSON.stringify(requestBody),
			});

			if (!response.ok) {
				console.error(
					`Failed to update payment status: ${response.statusText}`,
				);
				throw new Error(
					`Failed to update payment status: ${response.statusText}`,
				);
			}

			return await response.json();
		} catch (error) {
			console.error("Error updating payment status:", error);
			throw error;
		}
	}

	/**
	 * Get request headers with authorization
	 * @param sessionId The session ID for authentication
	 */
	private getHeaders(sessionId: string) {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
			"X-Session-Id": sessionId,
		};

		if (this.authToken) {
			headers.Authorization = `Bearer ${this.authToken}`;
		}

		return headers;
	}
}
