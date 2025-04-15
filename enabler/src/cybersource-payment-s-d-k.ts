/**
 * Represents a CybersourcePaymentSDK SDK.
 */
export interface CybersourcePaymentSDKOptions {
  environment: string;
  authToken?: string;
}

export class CybersourcePaymentSDK {
  environment: string;
  authToken?: string;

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

      // Check if the response status is 401 (Unauthorized) - Session expired
      if (response.status === 401) {
        const responseData = await response.json();

        // Create a detailed error with expiration information
        const error = new Error(responseData.message || 'Session expired');
        (error as any).status = 401;
        (error as any).expiredAt = responseData.expiredAt;
        (error as any).details = responseData;

        console.error('Session expired:', responseData);
        throw error;
      }

      // Check if the response status is 404 (Not Found) - Cart not found
      if (response.status === 404) {
        const responseData = await response.json();

        // Create a detailed error with cart information
        const error = new Error(responseData.message || 'Cart not found');
        (error as any).status = 404;
        (error as any).details = responseData;

        console.error('Cart not found:', responseData);
        throw error;
      }

      const responseText = await response.text();
      console.log('Session response status:', response.status);

      if (!response.ok) {
        // Log more details about the error
        console.error(`Failed to create payment session: ${response.status} ${response.statusText}`);
        console.error('Response body:', responseText);

        throw new Error(`Failed to create payment session: ${response.statusText}`);
      }

      // Parse the JSON response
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
   * @param paymentData The payment data including card details
   * @param authToken Optional token to override the instance token
   */
  async processPayment(
    processorUrl: string,
    sessionId: string,
    paymentData: {
      clientReferenceInformation: { code: string };
      paymentInformation: {
        card: {
          number: string;
          expirationMonth: string;
          expirationYear: string;
        }
      };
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
      }
    },
    authToken?: string
  ): Promise<{
    paymentReference: string;
    transactionId: string;
    status: string;
  }> {
    try {
      const headers = this.getHeaders(sessionId);
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }

      const response = await fetch(`${processorUrl}/operations/payments`, {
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
      // Make a lightweight call to the config endpoint to test authentication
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
   * @param processorUrl The URL to the processor API
   * @param sessionId The session ID for authentication
   * @param authToken Optional token to override the instance token
   */
  async getCaptureContext(
    processorUrl: string,
    sessionId: string,
    authToken?: string
  ): Promise<{
    clientLibrary: string;
    clientLibraryIntegrity: string;
    captureContext: string;
  }> {
    try {
      const headers = this.getHeaders(sessionId);
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }

      const response = await fetch(`${processorUrl}/capture-context`, {
        method: 'GET',
        headers,
      });

      console.log('Capture context response:', response);

      if (!response.ok) {
        console.error(`Failed to get capture context: ${response.statusText}`);
        throw new Error(`Failed to get capture context: ${response.statusText}`);
      }

      const { captureContext } = await response.json();

      // Decode the JWT to get clientLibrary and clientLibraryIntegrity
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
}
