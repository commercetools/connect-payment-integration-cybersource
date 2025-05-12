import { CommercetoolsProduct } from "@/dtos/commercetools.dto.ts";

/**
 * Represents a CybersourcePaymentSDK SDK.
 */
export interface CybersourcePaymentSDKOptions {
    environment: string;
    authToken?: string;
}

export interface InitialCaptureContextRequest {
    processorUrl: string,
    sessionId: string,
    totalAmount: string,
    currency: string,
    country: string,
    billTo?: {
        firstName?: string,
        lastName?: string,
        address1?: string,
        address2?: string,
        address3?: string,
        locality?: string, // city
        administrativeArea?: string, // state/province
        postalCode?: string,
        country?: string,
        phoneNumber?: string,
        email?: string
    }
}

interface ProjectConfig {
    authUrl: string,
    clientId: string,
    clientSecret: string,
    projectKey: string
}

export class CybersourcePaymentSDK {
    environment: string;
    authToken?: string;
    private processorUrl: string;
    private sessionId?: string;

    /**
     * Creates an instance of CybersourcePaymentSDK.
     * @param options - The options for initializing the SDK.
     */
    constructor(options: CybersourcePaymentSDKOptions) {
        this.environment = options.environment;
        this.authToken = options.authToken;
        console.log('CybersourcePaymentSDK constructor', this.environment);
    }

    /**
     * Initializes the SDK with the specified options.
     * @param opts - The options for initializing the SDK.
     */
    init(opts: any) {
        console.log('CybersourcePaymentSDK init', opts);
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
     * @param processorUrl The URL to the processor API
     * @param sessionId The session ID for authentication
     * @param authToken Optional token to override the instance token
     */
    async getSupportedPaymentComponents(
        processorUrl: string,
        sessionId: string,
        authToken?: string
    ): Promise<{
        dropins: Array<{ type: string }>;
        components: Array<{ type: string; subtypes?: string[] }>;
    }> {
        try {
            const headers = this.getHeaders(sessionId);
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }

            const response = await fetch(`${processorUrl}/operations/payment-components`, {
                method: 'GET',
                headers,
            });

            if (!response.ok) {
                console.error(`Failed to fetch payment components: ${response.statusText}`);
                throw new Error(`Failed to fetch payment components: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('Error fetching payment components:', error);
            // Return default components if fetch fails
            return {
                dropins: [{ type: 'embedded' }],
                components: [{ type: 'card' }],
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
        authToken?: string
    ): Promise<{
        sessionData: {
            id: string;
            context: string;
        };
        paymentReference: string;
    }> {
        try {
            console.log('Creating session with:', {
                processorUrl,
                sessionId: sessionId ? `${sessionId.substr(0, 6)}...` : 'missing',
                returnUrl,
            });

            const headers = this.getHeaders(sessionId);
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }

            const response = await fetch(`${processorUrl}/operations/sessions`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    returnUrl,
                }),
            });

            if (response.status === 401) {
                const responseData = await response.json();

                const error = new Error(responseData.message || 'Session expired');
                (error as any).status = 401;
                (error as any).expiredAt = responseData.expiredAt;
                (error as any).details = responseData;

                console.error('Session expired:', responseData);
                throw error;
            }

            if (response.status === 404) {
                const responseData = await response.json();
                const error = new Error(responseData.message || 'Cart not found');
                (error as any).status = 404;
                (error as any).details = responseData;

                console.error('Cart not found:', responseData);
                throw error;
            }

            const responseText = await response.text();
            console.log('Session response status:', response.status);

            if (!response.ok) {
                console.error(`Failed to create payment session: ${response.status} ${response.statusText}`);
                console.error('Response body:', responseText);

                throw new Error(`Failed to create payment session: ${response.statusText}`);
            }

            let jsonResponse;
            try {
                jsonResponse = JSON.parse(responseText);
            } catch (e) {
                console.error('Failed to parse JSON response:', e);
                throw new Error('Invalid response format from server');
            }

            return jsonResponse;
        } catch (error) {
            console.error('Error creating payment session:', error);
            throw error;
        }
    }

    /**
     * Process a payment with Cybersource
     * @param processorUrl The URL to the processor API
     * @param sessionId The session ID for authentication
     * @param transientToken The transient token for payment
     * @param billTo Optional billing information
     */
    async processPayment(
        processorUrl: string,
        sessionId: string,
        transientToken: string,
        billTo?: {
            firstName?: string;
            lastName?: string;
            address1?: string;
            address2?: string;
            address3?: string;
            locality?: string;
            administrativeArea?: string;
            postalCode?: string;
            country?: string;
            phoneNumber?: string;
            email?: string;
        }
    ): Promise<{
        paymentReference: string;
        transactionId: string;
        status: string;
    }> {
        try {
            const headers = this.getHeaders(sessionId);

            const paymentData = {
                transientToken,
                ...(billTo && { billTo })
            };

            const response = await fetch(`${processorUrl}/payments`, {
                method: 'POST',
                headers,
                body: JSON.stringify(paymentData),
            });

            if (!response.ok) {
                console.error(`Failed to process payment: ${response.statusText}`);
                throw new Error(`Failed to process payment: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('Error processing payment:', error);
            throw error;
        }
    }

    /**
     * Update payment status in Commercetools
     * @param processorUrl The URL to the processor API
     * @param sessionId The session ID for authentication
     * @param paymentReference The payment reference
     * @param transactionId The transaction ID
     * @returns The updated payment status
     */
    async updatePaymentStatus(
        processorUrl: string,
        sessionId: string,
        paymentReference: string,
        transactionId: string
    ): Promise<{
        status: string;
    }> {
        try {
            const headers = this.getHeaders(sessionId);

            console.log('Updating payment status:', { paymentReference, transactionId });

            const response = await fetch(`${processorUrl}/payments/update-status`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    paymentReference,
                    transactionId
                }),
            });

            if (!response.ok) {
                console.error(`Failed to update payment status: ${response.statusText}`);
                throw new Error(`Failed to update payment status: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('Error updating payment status:', error);
            throw error;
        }
    }

    /**
     * Process a digital wallet payment with Cybersource
     * @param processorUrl The URL to the processor API
     * @param sessionId The session ID for authentication
     * @param walletType The type of digital wallet ('apple-pay' or 'google-pay')
     * @param tokenData The encrypted payment token from the wallet
     * @param orderInformation Order and billing information
     * @param clientReferenceInformation Reference information for the transaction
     * @param authToken Optional token to override the instance token
     */
    async processDigitalWalletPayment(
        processorUrl: string,
        sessionId: string,
        walletType: 'apple-pay' | 'google-pay',
        tokenData: string,
        orderInformation: {
            amountDetails: { totalAmount: string; currency: string };
            billTo: {
                firstName: string;
                lastName: string;
                address1: string;
                locality: string;
                administrativeArea: string;
                postalCode: string;
                country: string;
                email: string;
                phoneNumber: string;
            }
        },
        clientReferenceInformation: { code: string },
        authToken?: string
    ): Promise<{
        paymentReference: string;
        transactionId: string;
        status: string;
    }> {
        try {
            console.log(`Processing ${walletType} payment`, {
                clientReference: clientReferenceInformation.code,
                tokenPresent: !!tokenData,
                amount: orderInformation.amountDetails.totalAmount,
                currency: orderInformation.amountDetails.currency,
            });

            const paymentData = {
                walletType,
                tokenData,
                orderInformation,
                clientReferenceInformation,
            };

            const headers = this.getHeaders(sessionId);
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }

            const response = await fetch(`${processorUrl}/operations/digital-wallet-payments`, {
                method: 'POST',
                headers,
                body: JSON.stringify(paymentData),
            });

            if (!response.ok) {
                console.error(`Failed to process ${walletType} payment: ${response.statusText}`);
                throw new Error(`Failed to process ${walletType} payment: ${response.statusText}`);
            }

            const result = await response.json();
            console.log(`${walletType} payment processed successfully:`, result);
            return result;
        } catch (error) {
            console.error(`Error processing ${walletType} payment:`, error);
            throw error;
        }
    }

    /**
     * Check if the session is active
     * @param processorUrl The URL to the processor API
     * @param sessionId The session ID to check
     * @param authToken Optional token to override the instance token
     */
    async isSessionActive(processorUrl: string, sessionId: string, authToken?: string): Promise<boolean> {
        try {
            const headers = this.getHeaders(sessionId);
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }

            const response = await fetch(`${processorUrl}/operations/config`, {
                method: 'GET',
                headers,
            });

            return response.ok;
        } catch (error) {
            console.error('Error checking session status:', error);
            return false;
        }
    }

    /**
     * Get capture context from Cybersource
     * @param request
     */
    async getCaptureContext(
        request: InitialCaptureContextRequest
    ): Promise<{
        clientLibrary: string;
        clientLibraryIntegrity: string;
        captureContext: string;
    }> {
        try {
            const headers = this.getHeaders(request.sessionId);
            headers['Content-Type'] = 'application/json';

            const captureContextRequest = {
                totalAmount: request.totalAmount,
                currency: request.currency,
                country: request.country,
            };

            console.log('Getting capture context with request:', {
                ...captureContextRequest,
                hasBillingInfo: !!request.billTo
            });

            const response = await fetch(`${request.processorUrl}/capture_context`, {
                method: 'POST',
                headers,
                body: JSON.stringify(captureContextRequest)
            });

            if (!response.ok) {
                console.error(`Failed to get capture context: ${response.statusText}`);
                throw new Error(`Failed to get capture context: ${response.statusText}`);
            }

            const responseData = await response.json();

            const captureContext = responseData.captureContext;
            const [, payloadBase64] = captureContext.split('.');
            const payload = JSON.parse(atob(payloadBase64));

            const ctx = payload.ctx[0].data;

            return {
                clientLibrary: ctx.clientLibrary,
                clientLibraryIntegrity: ctx.clientLibraryIntegrity,
                captureContext
            };
        } catch (error) {
            console.error('Error getting capture context:', error);
            throw error;
        }
    }

    /**
     * Show a specific step in the payment flow
     * @param stepId The ID of the step to show
     */
    showStep(stepId: string): void {
        document.querySelectorAll('.step-container').forEach(container => {
            container.classList.remove('active');
        });
        document.getElementById(stepId)?.classList.add('active');
    }

    /**
     * Create a new cart
     * @param authUrl The authentication URL
     * @param apiUrl The API URL
     * @param projectKey The project key
     * @param clientId The client ID
     * @param clientSecret The client secret
     * @param currency The currency
     * @param country The country
     * @param amount The amount
     */
    async createCart(
        authUrl: string,
        apiUrl: string,
        projectKey: string,
        clientId: string,
        clientSecret: string,
        currency: string,
        country: string,
        amount: number
    ): Promise<string> {
        try {
            const config: ProjectConfig = {
                authUrl,
                clientId,
                clientSecret,
                projectKey
            }


            const accessToken = await this.getAccessToken(config);

            const cartResponse = await fetch(`${apiUrl}/${projectKey}/carts`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    currency,
                    country,
                    totalPrice: {
                        type: "centPrecision",
                        currencyCode: currency,
                        centAmount: amount * 100,
                        fractionDigits: 2
                    },
                    key: "payment-cart-" + Date.now(),
                    taxMode: "Platform",
                    taxRoundingMode: "HalfEven",
                    taxCalculationMode: "LineItemLevel",
                    inventoryMode: "ReserveOnOrder",
                    shippingMode: "Single",
                    shippingAddress: {
                        streetName: "testStreet",
                        country
                    },
                    origin: "Customer",
                    deleteDaysAfterLastModification: 90
                })
            });
            await this.loadProducts(authUrl, apiUrl, projectKey, clientId, clientSecret);

            const cart = await cartResponse.json();
            const cartIdElement = document.getElementById("cartId");
            if (cartIdElement) {
                cartIdElement.textContent = cart.id;
            }
            this.showStep('step-cart');
            return cart.id;
        } catch (error) {
            console.error('Error creating cart:', error);
            const errorOutput = document.getElementById("errors-output");
            if (errorOutput) {
                errorOutput.textContent = 'Failed to create cart. Please try again.';
            }
            throw error;
        }
    }

    async loadProducts(authUrl: string,
        apiUrl: string,
        projectKey: string,
        clientId: string,
        clientSecret: string,) {

        const config: ProjectConfig = {
            authUrl,
            clientId,
            clientSecret,
            projectKey
        }


        const accessToken = await this.getAccessToken(config);

        const productsResponse = await fetch(`${apiUrl}/${projectKey}/products?limit=5`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
        });

        const productsData = await productsResponse.json();

        const allProducts = productsData.results as CommercetoolsProduct[]


        return allProducts.map((product) => product.masterData.current)


    }

    async getAccessToken(config: ProjectConfig): Promise<string> {
        try {

            const { authUrl, clientId, clientSecret, projectKey } = config;

            const tokenResponse = await fetch(`${authUrl}/oauth/token`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: `grant_type=client_credentials&scope=manage_project:${projectKey}`
            });

            const tokenData = await tokenResponse.json();
            return tokenData.access_token;
        } catch (error) {
            console.error('Error getting access token:', error);
            const errorOutput = document.getElementById("errors-output");
            if (errorOutput) {
                errorOutput.textContent = 'Failed to get access token. Please try again.';
            }
            throw error;
        }
    }


    /**
     * Initialize the payment process
     * @param processorUrl The processor URL
     * @param sessionId The session ID
     * @param paymentDetails The payment details including amount, currency, country and billing information
     * @param onComplete Callback for payment completion
     * @param onError Callback for payment errors
     */
    async initializePayment(
        processorUrl: string,
        sessionId: string,
        paymentDetails: {
            totalAmount: string;
            currency: string;
            country: string;
            billTo?: {
                firstName?: string;
                lastName?: string;
                address1?: string;
                address2?: string;
                address3?: string;
                locality?: string;
                administrativeArea?: string;
                postalCode?: string;
                country?: string;
                phoneNumber?: string;
                email?: string;
            };
        },
        onComplete: (result: { isSuccess: boolean; paymentReference: string }) => void,
        onError: (error: Error) => void
    ): Promise<void> {
        if (!processorUrl || !sessionId) {
            throw new Error('Processor URL and session ID are required');
        }

        if (!paymentDetails.currency || !paymentDetails.country || !paymentDetails.totalAmount) {
            throw new Error('Currency, country, and amount are required');
        }

        if (parseFloat(paymentDetails.totalAmount) <= 0) {
            throw new Error('Amount must be greater than 0');
        }

        this.processorUrl = processorUrl;
        this.sessionId = sessionId;

        try {
            const request: InitialCaptureContextRequest = {
                processorUrl,
                sessionId,
                totalAmount: paymentDetails.totalAmount,
                currency: paymentDetails.currency,
                country: paymentDetails.country,
                ...(paymentDetails.billTo && { billTo: paymentDetails.billTo })
            };

            console.log('Initializing payment with request:', request);

            const { clientLibrary, clientLibraryIntegrity, captureContext } =
                await this.getCaptureContext(request);

            if (!clientLibrary || !captureContext) {
                throw new Error('Missing required capture context data');
            }

            // Set capture context in the form
            const captureContextElement = document.getElementById("captureContext");
            if (captureContextElement) {
                captureContextElement.setAttribute('value', captureContext);
            }

            const script = document.createElement("script");
            script.src = clientLibrary;
            if (clientLibraryIntegrity) {
                script.integrity = clientLibraryIntegrity;
                script.crossOrigin = "anonymous";
            }

            const scriptLoaded = new Promise((resolve, reject) => {
                script.onload = resolve;
                script.onerror = reject;
            });

            // Append script to document
            document.head.appendChild(script);

            // Wait for script to load
            await scriptLoaded;

            // Initialize payment flow
            const authForm = document.getElementById("authForm");
            const transientToken = document.getElementById("transientToken");

            const showArgs = {
                containers: {
                    paymentSelection: "#buttonPaymentListContainer"
                }
            };

            try {
                await (window as any).Accept(captureContext)
                    .then(function (accept: any) {
                        return accept.unifiedPayments();
                    })
                    .then(function (up: any) {
                        return up.show(showArgs);
                    })
                    .then(async (tt: string) => {
                        console.log('tt', tt);
                        const response = await this.processPayment(processorUrl, sessionId, tt, paymentDetails.billTo);
                        console.log('payment response', response);

                        // Update payment status in Commercetools
                        try {
                            const statusUpdate = await this.updatePaymentStatus(
                                processorUrl,
                                sessionId,
                                response.paymentReference,
                                response.transactionId
                            );
                            console.log('Payment status updated successfully:', statusUpdate);
                        } catch (updateError) {
                            console.error('Failed to update payment status:', updateError);
                            // Continue even if status update fails - the frontend can retry later
                        }

                        if (transientToken) {
                            transientToken.setAttribute('value', tt);
                        }
                        if (authForm && authForm instanceof HTMLFormElement) {
                            authForm.submit();
                        }
                        onComplete({ isSuccess: true, paymentReference: response.paymentReference || tt });
                    })
                    .catch(function (error: Error) {
                        console.error("Payment error:", error);
                        const errorOutput = document.getElementById("errors-output");
                        if (errorOutput) {
                            errorOutput.textContent = error.message || "Payment failed";
                        }
                        onError(error);
                    });
            } catch (error) {
                console.error("Error in payment flow:", error);
                onError(error as Error);
            }
        } catch (error) {
            console.error('Error initializing payment:', error);
            const errorOutput = document.getElementById("errors-output");
            if (errorOutput) {
                errorOutput.textContent = 'Failed to initialize payment form. Please try again.';
            }
            onError(error as Error);
        }
    }

    /**
     * Get request headers with authorization
     * @param sessionId The session ID for authentication
     */
    private getHeaders(sessionId: string) {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Session-Id': sessionId,
        };

        if (this.authToken) {
            headers['Authorization'] = `Bearer ${this.authToken}`;
        }

        return headers;
    }

}
