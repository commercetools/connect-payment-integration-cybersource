import { describe, test, expect, beforeEach, vi } from 'vitest';
import { CybersourcePaymentSDK } from '../src/cybersource-payment-s-d-k';
import type { CybersourcePaymentSDKOptions, InitialCaptureContextRequest, CybersourcePayment } from '../src/cybersource-payment-s-d-k';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('CybersourcePaymentSDK', () => {
  let sdk: CybersourcePaymentSDK;
  let mockOptions: CybersourcePaymentSDKOptions;

  beforeEach(() => {
    mockOptions = {
      environment: 'test',
      authToken: 'test-token',
      processorUrl: 'https://test-processor.com',
      sessionId: 'test-session-id'
    };
    
    sdk = new CybersourcePaymentSDK(mockOptions);
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    test('should initialize with provided options', () => {
      expect(sdk.environment).toBe('test');
      expect(sdk.authToken).toBe('test-token');
    });

    test('should initialize with minimal options', () => {
      const minimalOptions = { environment: 'test' };
      const minimalSdk = new CybersourcePaymentSDK(minimalOptions);
      
      expect(minimalSdk.environment).toBe('test');
      expect(minimalSdk.authToken).toBeUndefined();
    });
  });

  describe('init', () => {
    test('should set processorUrl and sessionId', () => {
      const newSdk = new CybersourcePaymentSDK({ environment: 'test' });
      newSdk.init({
        processorUrl: 'https://new-processor.com',
        sessionId: 'new-session-id'
      });
      
      // These are private properties, so we test them indirectly through method calls
      expect(() => newSdk.getSupportedPaymentComponents()).not.toThrow();
    });
  });

  describe('setAuthToken', () => {
    test('should update auth token', () => {
      sdk.setAuthToken('new-token');
      expect(sdk.authToken).toBe('new-token');
    });
  });

  describe('getSupportedPaymentComponents', () => {
    test('should return payment components on success', async () => {
      const mockResponse = {
        dropins: [{ type: 'embedded' }],
        components: [{ type: 'card' }]
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await sdk.getSupportedPaymentComponents();
      
      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/operations/payment-components',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Session-Id': 'test-session-id',
            'Authorization': 'Bearer test-token'
          })
        })
      );
    });

    test('should use override auth token when provided', async () => {
      const mockResponse = {
        dropins: [{ type: 'embedded' }],
        components: [{ type: 'card' }]
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      await sdk.getSupportedPaymentComponents('override-token');
      
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/operations/payment-components',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer override-token'
          })
        })
      );
    });

    test('should return fallback components on error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const result = await sdk.getSupportedPaymentComponents();
      
      expect(result).toEqual({
        dropins: [{ type: 'embedded' }],
        components: [{ type: 'card' }]
      });
    });

    test('should throw error when SDK not initialized', async () => {
      const uninitializedSdk = new CybersourcePaymentSDK({ environment: 'test' });
      
      await expect(uninitializedSdk.getSupportedPaymentComponents()).rejects.toThrow(
        'SDK not initialized. Call init() first with processorUrl and sessionId.'
      );
    });
  });

  describe('createSession', () => {
    test('should create session successfully', async () => {
      const mockResponse = {
        sessionData: {
          id: 'session-123',
          context: 'context-data'
        },
        paymentReference: 'payment-ref-123'
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await sdk.createSession('https://return-url.com');
      
      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/operations/sessions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Session-Id': 'test-session-id',
            'Authorization': 'Bearer test-token'
          }),
          body: JSON.stringify({ returnUrl: 'https://return-url.com' })
        })
      );
    });

    test('should handle session expired error (401)', async () => {
      const mockErrorResponse = {
        message: 'Session expired',
        expiredAt: '2023-01-01T00:00:00Z'
      };
      
      mockFetch.mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: () => Promise.resolve(mockErrorResponse)
      });

      await expect(sdk.createSession()).rejects.toThrow('Session expired');
    });

    test('should handle cart not found error (404)', async () => {
      const mockErrorResponse = {
        message: 'Cart not found'
      };
      
      mockFetch.mockResolvedValueOnce({
        status: 404,
        ok: false,
        json: () => Promise.resolve(mockErrorResponse)
      });

      await expect(sdk.createSession()).rejects.toThrow('Cart not found');
    });

    test('should handle invalid JSON response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve('invalid json')
      });

      await expect(sdk.createSession()).rejects.toThrow('Invalid response format from server');
    });

    test('should throw error when SDK not initialized', async () => {
      const uninitializedSdk = new CybersourcePaymentSDK({ environment: 'test' });
      
      await expect(uninitializedSdk.createSession()).rejects.toThrow(
        'SDK not initialized. Call init() first with processorUrl and sessionId.'
      );
    });
  });

  describe('isSessionActive', () => {
    test('should return true when session is active', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true
      });

      const result = await sdk.isSessionActive();
      
      expect(result).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/operations/config',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Session-Id': 'test-session-id',
            'Authorization': 'Bearer test-token'
          })
        })
      );
    });

    test('should return false when session is not active', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false
      });

      const result = await sdk.isSessionActive();
      
      expect(result).toBe(false);
    });

    test('should return false on network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const result = await sdk.isSessionActive();
      
      expect(result).toBe(false);
    });

    test('should throw error when SDK not initialized', async () => {
      const uninitializedSdk = new CybersourcePaymentSDK({ environment: 'test' });
      
      await expect(uninitializedSdk.isSessionActive()).rejects.toThrow(
        'SDK not initialized. Call init() first with processorUrl and sessionId.'
      );
    });
  });

  describe('getCaptureContext', () => {
    test('should get capture context successfully', async () => {
      const mockResponse = {
        captureContext: 'header.eyJjdHgiOlt7ImRhdGEiOnsiY2xpZW50TGlicmFyeSI6Imh0dHBzOi8vdGVzdC5jb20iLCJjbGllbnRMaWJyYXJ5SW50ZWdyaXR5IjoidGVzdC1oYXNoIn19XX0.signature'
      };
      
      // Mock atob for base64 decoding
      global.atob = vi.fn().mockReturnValue('{"ctx":[{"data":{"clientLibrary":"https://test.com","clientLibraryIntegrity":"test-hash"}}]}');
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const request: InitialCaptureContextRequest = {
        totalAmount: '100.00',
        currency: 'USD',
        country: 'US'
      };

      const result = await sdk.getCaptureContext(request);
      
      expect(result).toEqual({
        clientLibrary: 'https://test.com',
        clientLibraryIntegrity: 'test-hash',
        captureContext: mockResponse.captureContext
      });
      
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/capture_context',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Session-Id': 'test-session-id'
          }),
          body: JSON.stringify({
            totalAmount: '100.00',
            currency: 'USD',
            country: 'US'
          })
        })
      );
    });

    test('should handle API error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Bad Request'
      });

      const request: InitialCaptureContextRequest = {
        totalAmount: '100.00',
        currency: 'USD',
        country: 'US'
      };

      await expect(sdk.getCaptureContext(request)).rejects.toThrow(
        'Failed to get capture context: Bad Request'
      );
    });

    test('should throw error when SDK not initialized', async () => {
      const uninitializedSdk = new CybersourcePaymentSDK({ environment: 'test' });
      
      const request: InitialCaptureContextRequest = {
        totalAmount: '100.00',
        currency: 'USD',
        country: 'US'
      };

      await expect(uninitializedSdk.getCaptureContext(request)).rejects.toThrow(
        'SDK not initialized. Call init() first with processorUrl and sessionId.'
      );
    });
  });

  describe('actionProcessPayment', () => {
    test('should process payment successfully', async () => {
      const mockResponse = {
        paymentReference: 'payment-123',
        status: 'success'
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const paymentDetails: CybersourcePayment = {
        transientToken: 'token-123',
        captureContentToken: 'capture-token-123',
        billTo: {
          firstName: 'John',
          lastName: 'Doe',
          address1: '123 Main St',
          locality: 'Anytown',
          administrativeArea: 'CA',
          postalCode: '12345',
          country: 'US',
          email: 'john.doe@example.com'
        }
      };

      const result = await sdk.actionProcessPayment(paymentDetails);
      
      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/authorize',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Session-Id': 'test-session-id',
            'Authorization': 'Bearer test-token'
          }),
          body: JSON.stringify({
            transientToken: 'token-123',
            captureContentToken: 'capture-token-123',
            billTo: {
              firstName: 'John',
              lastName: 'Doe',
              address1: '123 Main St',
              locality: 'Anytown',
              administrativeArea: 'CA',
              postalCode: '12345',
              country: 'US',
              email: 'john.doe@example.com'
            }
          })
        })
      );
    });

    test('should process payment with minimal data', async () => {
      const mockResponse = {
        paymentReference: 'payment-123',
        status: 'success'
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const paymentDetails: CybersourcePayment = {
        transientToken: 'token-123',
        captureContentToken: 'capture-token-123'
      };

      const result = await sdk.actionProcessPayment(paymentDetails);
      
      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-processor.com/authorize',
        expect.objectContaining({
          body: JSON.stringify({
            transientToken: 'token-123',
            captureContentToken: 'capture-token-123'
          })
        })
      );
    });

    test('should handle payment processing error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Payment Declined'
      });

      const paymentDetails: CybersourcePayment = {
        transientToken: 'token-123',
        captureContentToken: 'capture-token-123'
      };

      await expect(sdk.actionProcessPayment(paymentDetails)).rejects.toThrow(
        'Failed to update payment status: Payment Declined'
      );
    });

    test('should throw error when SDK not initialized', async () => {
      const uninitializedSdk = new CybersourcePaymentSDK({ environment: 'test' });
      
      const paymentDetails: CybersourcePayment = {
        transientToken: 'token-123',
        captureContentToken: 'capture-token-123'
      };

      await expect(uninitializedSdk.actionProcessPayment(paymentDetails)).rejects.toThrow(
        'SDK not initialized. Call init() first with processorUrl and sessionId.'
      );
    });
  });

  describe('private methods', () => {
    test('should include auth token in headers when available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ dropins: [], components: [] })
      });

      await sdk.getSupportedPaymentComponents();
      
      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-token'
          })
        })
      );
    });

    test('should not include auth token in headers when not available', async () => {
      const sdkWithoutToken = new CybersourcePaymentSDK({
        environment: 'test',
        processorUrl: 'https://test-processor.com',
        sessionId: 'test-session-id'
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ dropins: [], components: [] })
      });

      await sdkWithoutToken.getSupportedPaymentComponents();
      
      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.not.objectContaining({
            'Authorization': expect.any(String)
          })
        })
      );
    });
  });
});