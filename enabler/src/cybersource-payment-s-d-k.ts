export interface CybersourcePaymentSDKOptions {
	environment: string;
	authToken?: string;
}

export interface CybersourcePayment {
	processorUrl: string;
	sessionId: string;
	transientToken: string;
	captureContentToken: string;
	billTo?: {
		firstName?: string;
		lastName?: string;
		address1?: string;
		address2?: string;
		address3?: string;
		locality?: string; // city
		administrativeArea?: string; // state/province
		postalCode?: string;
		country?: string;
		phoneNumber?: string;
		email?: string;
	};
	shipTo?: {
		firstName?: string;
		lastName?: string;
		address1?: string;
		address2?: string;
		address3?: string;
		locality?: string; // city
		administrativeArea?: string; // state/province
		postalCode?: string;
		country?: string;
		phoneNumber?: string;
	};
}

export interface InitialCaptureContextRequest {
	processorUrl: string;
	sessionId: string;
	totalAmount: string;
	currency: string;
	country: string;
	billTo?: {
		firstName?: string;
		lastName?: string;
		address1?: string;
		address2?: string;
		address3?: string;
		locality?: string; // city
		administrativeArea?: string; // state/province
		postalCode?: string;
		country?: string;
		phoneNumber?: string;
		email?: string;
	};
}

export class CybersourcePaymentSDK {
	environment: string;
	authToken?: string;
	// private processorUrl: string;
	// private sessionId?: string;

	/**
	 * Creates an instance of CybersourcePaymentSDK.
	 * @param options - The options for initializing the SDK.
	 */
	constructor(options: CybersourcePaymentSDKOptions) {
		this.environment = options.environment;
		this.authToken = options.authToken;
	}

	/**
	 * Initializes the SDK with the specified options.
	 * @param opts - The options for initializing the SDK.
	 */
	init(_opts: unknown) {}

	/**
	 * Set authorization token
	 * @param token The authorization token
	 */
	setAuthToken(token: string) {
		this.authToken = token;
	}

	/**
	 * Retrieve supported payment components from the processor
	 * @param processorUrl The URL to the processor API
	 * @param sessionId The session ID for authentication
	 * @param authToken Optional token to override the instance token
	 */
	async getSupportedPaymentComponents(
		processorUrl: string,
		sessionId: string,
		authToken?: string,
	): Promise<{
		dropins: Array<{ type: string }>;
		components: Array<{ type: string; subtypes?: string[] }>;
	}> {
		try {
			const headers = this.getHeaders(sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(
				`${processorUrl}/operations/payment-components`,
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
	 * @param processorUrl The URL to the processor API
	 * @param sessionId The session ID for authentication
	 * @param returnUrl The return URL after payment completion
	 * @param authToken Optional token to override the instance token
	 */
	async createSession(
		processorUrl: string,
		sessionId: string,
		returnUrl?: string,
		authToken?: string,
	): Promise<{
		sessionData: {
			id: string;
			context: string;
		};
		paymentReference: string;
	}> {
		try {
			const headers = this.getHeaders(sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(`${processorUrl}/operations/sessions`, {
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
	 * @param processorUrl The URL to the processor API
	 * @param sessionId The session ID to check
	 * @param authToken Optional token to override the instance token
	 */
	async isSessionActive(
		processorUrl: string,
		sessionId: string,
		authToken?: string,
	): Promise<boolean> {
		try {
			const headers = this.getHeaders(sessionId);
			if (authToken) {
				headers.Authorization = `Bearer ${authToken}`;
			}

			const response = await fetch(`${processorUrl}/operations/config`, {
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
	async getCaptureContext(request: InitialCaptureContextRequest): Promise<{
		clientLibrary: string;
		clientLibraryIntegrity: string;
		captureContext: string;
	}> {
		try {
			const headers = this.getHeaders(request.sessionId);
			headers["Content-Type"] = "application/json";

			const captureContextRequest = {
				totalAmount: request.totalAmount,
				currency: request.currency,
				country: request.country,
			};

			const response = await fetch(`${request.processorUrl}/capture_context`, {
				method: "POST",
				headers,
				body: JSON.stringify(captureContextRequest),
			});

			if (!response.ok) {
				throw new Error(
					`Failed to get capture context: ${response.statusText}`,
				);
			}

			const responseData = await response.json();

			const captureContext = responseData.captureContext;

			const [, payloadBase64] = captureContext.split(".");
			const payload = JSON.parse(atob(payloadBase64));

			const ctx = payload.ctx[0].data;

			return {
				clientLibrary: ctx.clientLibrary,
				clientLibraryIntegrity: ctx.clientLibraryIntegrity,
				captureContext,
			};
		} catch (error) {
			console.error("Error getting capture context:", error);
			throw error;
		}
	}

	async actionProcessPayment(paymentDetails: CybersourcePayment) {
		try {
			const {
				transientToken,
				captureContentToken,
				sessionId,
				processorUrl,
				billTo,
				shipTo,
			} = paymentDetails;
			const headers = this.getHeaders(sessionId);

			const requestBody: {
				transientToken: string;
				captureContentToken: string;
				billTo?: typeof billTo;
				shipTo?: typeof shipTo;
			} = {
				transientToken,
				captureContentToken,
			};

			// Add billing information if provided
			if (billTo) {
				requestBody.billTo = billTo;
			}

			// Add shipping information if provided
			if (shipTo) {
				requestBody.shipTo = shipTo;
			}

			const response = await fetch(`${processorUrl}/authorize`, {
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
