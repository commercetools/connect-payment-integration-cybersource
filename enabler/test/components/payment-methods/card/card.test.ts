import { describe, test, expect, beforeEach, vi } from 'vitest';
import { Card, CardBuilder } from '../../../../src/components/payment-methods/card/card';
import { CybersourcePaymentSDK } from '../../../../src/cybersource-payment-s-d-k';
import { PaymentMethod } from '../../../../src/payment-enabler/payment-enabler';
import type { BaseOptions } from '../../../../src/payment-enabler/cybersource-payment-enabler';
import type { ComponentOptions } from '../../../../src/payment-enabler/payment-enabler';

// Mock the SDK
vi.mock('../../../../src/cybersource-payment-s-d-k', () => ({
  CybersourcePaymentSDK: vi.fn().mockImplementation(() => ({
    init: vi.fn(),
    getCaptureContext: vi.fn(),
    isSessionActive: vi.fn(),
    actionProcessPayment: vi.fn()
  }))
}));

// Mock global objects and functions
const mockElement = {
  innerHTML: '',
  classList: {
    add: vi.fn(),
    remove: vi.fn()
  },
  textContent: ''
};

Object.defineProperty(global, 'document', {
  value: {
    querySelector: vi.fn((selector) => {
      // Return null for loading-state to simulate it doesn't exist initially
      if (selector === '#loading-state') {
        return mockElement;
      }
      if (selector === '#error-state') {
        return mockElement;
      }
      if (selector === '#card-form-container') {
        return mockElement;
      }
      // Return the mockElement for other selectors
      return mockElement;
    }),
    getElementById: vi.fn(),
    createElement: vi.fn(),
    head: {
      appendChild: vi.fn()
    }
  },
  writable: true
});

Object.defineProperty(global, 'window', {
  value: {
    Flex: vi.fn().mockImplementation(() => ({
      microform: vi.fn().mockReturnValue({
        createField: vi.fn().mockReturnValue({
          load: vi.fn(),
          on: vi.fn()
        }),
        createToken: vi.fn()
      })
    }))
  },
  writable: true
});

global.atob = vi.fn();

describe('CardBuilder', () => {
  let baseOptions: BaseOptions;
  let mockSdk: any;

  beforeEach(() => {
    mockSdk = new CybersourcePaymentSDK({ environment: 'test' });
    
    baseOptions = {
      sdk: mockSdk,
      processorUrl: 'https://test-processor.com',
      sessionId: 'test-session-id',
      environment: 'test',
      onComplete: vi.fn(),
      onError: vi.fn()
    };
    
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    test('should initialize with base options', () => {
      const builder = new CardBuilder(baseOptions);
      expect(builder.componentHasSubmit).toBe(true);
    });
  });

  describe('build', () => {
    test('should build Card component', () => {
      const builder = new CardBuilder(baseOptions);
      const componentOptions: ComponentOptions = {};
      
      const card = builder.build(componentOptions);
      
      expect(card).toBeInstanceOf(Card);
    });
  });
});

describe('Card', () => {
  let mockSdk: any;
  let baseOptions: BaseOptions;
  let componentOptions: ComponentOptions;
  let card: Card;
  let mockContainer: any;

  beforeEach(() => {
    mockSdk = new CybersourcePaymentSDK({ environment: 'test' });
    
    baseOptions = {
      sdk: mockSdk,
      processorUrl: 'https://test-processor.com',
      sessionId: 'test-session-id',
      environment: 'test',
      onComplete: vi.fn(),
      onError: vi.fn()
    };
    
    componentOptions = {
    };

    mockContainer = {
      innerHTML: '',
      querySelector: vi.fn()
    };

    vi.mocked(document.querySelector).mockReturnValue(mockContainer);
    
    card = new Card({
      paymentMethod: PaymentMethod.card,
      sdk: mockSdk,
      processorUrl: baseOptions.processorUrl,
      sessionId: baseOptions.sessionId,
      environment: baseOptions.environment,
      authToken: baseOptions.authToken,
      onComplete: baseOptions.onComplete,
      onError: baseOptions.onError,
      componentOptions: componentOptions
    });
    
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    test('should initialize with PaymentMethod.card', () => {
      // paymentMethod is now a protected property in the base class
      // We can verify it works by checking the component initializes correctly
      expect(card).toBeDefined();
      expect(card.init).toBeDefined();
    });
  });

  describe('mount', () => {
    test('should mount to DOM element', async () => {
      mockSdk.getCaptureContext.mockResolvedValue({
        clientLibrary: 'https://test-lib.com',
        clientLibraryIntegrity: 'test-hash',
        captureContext: 'test-context',
        paymentReference: 'mock-payment-id'
      });

      global.atob = vi.fn().mockReturnValue('{"ctx":[{"data":{"clientLibrary":"https://test-lib.com","clientLibraryIntegrity":"test-hash"}}]}');

      const mockScript = {
        src: '',
        integrity: '',
        crossOrigin: '',
        onload: null as any,
        onerror: null as any
      };

      vi.mocked(document.createElement).mockReturnValue(mockScript);

      // Mock the promise resolution for loading the script
      const mountPromise = card.mount('#test-selector');
      
      // Simulate script loading
      setTimeout(() => {
        if (mockScript.onload) {
          mockScript.onload();
        }
      }, 0);

      await mountPromise;

      expect(document.querySelector).toHaveBeenCalledWith('#test-selector');
      expect(mockContainer.innerHTML).toContain('cybersource-microform-container');
      expect(mockContainer.innerHTML).toContain('payment-form');
      expect(mockContainer.innerHTML).toContain('cardholderName');
      expect(mockContainer.innerHTML).toContain('number-container');
      expect(mockContainer.innerHTML).toContain('expMonth');
      expect(mockContainer.innerHTML).toContain('expYear');
      expect(mockContainer.innerHTML).toContain('securityCode-container');
    }, 10000);

    test('should throw error if container not found', async () => {
      vi.mocked(document.querySelector).mockReturnValue(null);

      await expect(card.mount('#non-existent')).rejects.toThrow(
        'Container with selector "#non-existent" not found'
      );
    });

    test('should handle getCaptureContext error', async () => {
      mockSdk.getCaptureContext.mockRejectedValue(new Error('Context error'));

      // Mock showError method to spy on it
      const showErrorSpy = vi.spyOn(card as any, 'showError').mockImplementation(() => {});

      await card.mount('#test-selector');

      expect(showErrorSpy).toHaveBeenCalledWith('Failed to initialize payment form. Please try again.');
      showErrorSpy.mockRestore();
    });
  });

  describe('submit', () => {
    beforeEach(() => {
      // Mock DOM elements
      const mockElements = {
        cardholderName: { value: 'John Doe' },
        expMonth: { value: '12' },
        expYear: { value: '2025' },
        flexresponse: { value: '' },
        errorsOutput: { textContent: '' }
      };

      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return mockElements.cardholderName;
        if (selector === '#expMonth') return mockElements.expMonth;
        if (selector === '#expYear') return mockElements.expYear;
        if (selector === '#flexresponse') return mockElements.flexresponse;
        if (selector === '#errors-output') return mockElements.errorsOutput;
        return null;
      });
    });

    test('should show error if microform not initialized', async () => {
      const mockErrorElement = { textContent: '' };
      vi.mocked(document.querySelector).mockReturnValue(mockErrorElement);

      await card.submit();

      expect(mockErrorElement.textContent).toContain('Payment form not initialized');
    });

    test('should validate form and show errors', async () => {
      // Mock microform instance
      (card as any).microformInstance = {
        createToken: vi.fn()
      };

      // Mock empty cardholder name
      const mockErrorElement = { textContent: '' };
      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return { value: '' };
        if (selector === '#expMonth') return { value: '12' };
        if (selector === '#expYear') return { value: '2025' };
        if (selector === '#errors-output') return mockErrorElement;
        return null;
      });

      await card.submit();

      expect(mockErrorElement.textContent).toContain('Cardholder name is required');
    });

    test('should handle session expired', async () => {
      (card as any).microformInstance = {
        createToken: vi.fn()
      };

      mockSdk.isSessionActive.mockResolvedValue(false);

      await card.submit();

      expect(baseOptions.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Session expired'
        })
      );
    });

    test('should process payment successfully', async () => {
      const mockMicroform = {
        createToken: vi.fn()
      };
      (card as any).microformInstance = mockMicroform;
      
      // Set the payment reference that would be set during mount
      (card as any).paymentReference = 'mock-payment-id';

      // Mock DOM elements for the test
      const mockFlexElement = { value: '' };
      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return { value: 'John Doe' };
        if (selector === '#expMonth') return { value: '12' };
        if (selector === '#expYear') return { value: '2025' };
        if (selector === '#flexresponse') return mockFlexElement;
        return null;
      });

      // Mock getElementById to return null for billing fields (so they don't interfere)
      vi.mocked(document.getElementById).mockImplementation((id) => {
        // Return null for billing fields so they don't interfere with the test
        if (id.startsWith('billTo_') || id.startsWith('shipTo_')) return null;
        return null;
      });

      mockSdk.isSessionActive.mockResolvedValue(true);
      mockSdk.actionProcessPayment.mockResolvedValue({
        payment: {
          id: 'test-payment-id',
          pspReference: 'test-psp-ref'
        }
      });

      // Mock successful token creation
      mockMicroform.createToken.mockImplementation((options, callback) => {
        // Call callback synchronously for test
        callback(null, 'test-token');
      });

      await card.submit();

      expect(mockSdk.actionProcessPayment).toHaveBeenCalledWith({
        transientToken: 'test-token',
        captureContentToken: 'test-token',
        paymentReference: 'mock-payment-id'
      });

      expect(baseOptions.onComplete).toHaveBeenCalledWith({
        isSuccess: true,
        paymentReference: 'test-payment-id'
      });
    });

    test('should handle token creation error', async () => {
      const mockMicroform = {
        createToken: vi.fn()
      };
      (card as any).microformInstance = mockMicroform;

      mockSdk.isSessionActive.mockResolvedValue(true);

      const tokenError = new Error('Token creation failed');
      mockMicroform.createToken.mockImplementation((options, callback) => {
        callback(tokenError, null);
      });

      await card.submit();

      expect(baseOptions.onError).toHaveBeenCalledWith(tokenError);
    });
  });


  describe('validation methods', () => {
    test('should validate form fields', () => {
      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return { value: '' };
        if (selector === '#expMonth') return { value: '' };
        if (selector === '#expYear') return { value: '' };
        return null;
      });

      const errors = (card as any).validateForm();
      
      expect(errors).toEqual([
        'Cardholder name is required.',
        'Expiry month is required.',
        'Expiry year is required.'
      ]);
    });

    test('should return no errors for valid form', () => {
      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return { value: 'John Doe' };
        if (selector === '#expMonth') return { value: '12' };
        if (selector === '#expYear') return { value: '2025' };
        return null;
      });

      const errors = (card as any).validateForm();
      
      expect(errors).toEqual([]);
    });
  });

  describe('card detection methods', () => {
    test('should handle card detection', () => {
      const mockCardBrandIcon = { className: '' };
      const mockSecurityCodeLabel = { textContent: '' };

      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#card-brand-icon') return mockCardBrandIcon;
        if (selector === '#security-code-label') return mockSecurityCodeLabel;
        return null;
      });

      const cardData = {
        card: [{
          name: 'visa',
          brandedName: 'Visa',
          cybsCardType: 'visa',
          securityCode: {
            name: 'CVV',
            length: 3
          },
          valid: true,
          couldBeValid: true
        }],
        empty: false,
        valid: true,
        couldBeValid: true
      };

      (card as any).handleCardDetection(cardData);

      // CSS modules generate hashed class names, so check if it contains the expected classes
      expect(mockCardBrandIcon.className).toContain('card-brand-icon');
      expect(mockCardBrandIcon.className).toContain('visa');
      expect(mockSecurityCodeLabel.textContent).toBe('CVV *');
    });

    test('should handle autocomplete data', () => {
      const mockElements = {
        cardholderName: { value: '' },
        expMonth: { value: '' },
        expYear: { value: '' }
      };

      vi.mocked(document.querySelector).mockImplementation((selector) => {
        if (selector === '#cardholderName') return mockElements.cardholderName;
        if (selector === '#expMonth') return mockElements.expMonth;
        if (selector === '#expYear') return mockElements.expYear;
        return null;
      });

      const autocompleteData = {
        name: 'John Doe',
        expirationMonth: '12',
        expirationYear: '2025'
      };

      (card as any).handleAutocomplete(autocompleteData);

      expect(mockElements.cardholderName.value).toBe('John Doe');
      expect(mockElements.expMonth.value).toBe('12');
      expect(mockElements.expYear.value).toBe('2025');
    });
  });

  describe('interface methods', () => {
    test('should implement showValidation', () => {
      // Mock the DOM elements that showValidation uses
      const mockElements = {
        cardholderName: { value: '', classList: { add: vi.fn() } },
        expMonth: { value: '', classList: { add: vi.fn() } },
        expYear: { value: '', classList: { add: vi.fn() } },
        errorsOutput: { textContent: '' },
        numberContainer: { classList: { add: vi.fn() } },
        securityCodeContainer: { classList: { add: vi.fn() } }
      };

      document.querySelector = vi.fn((selector: string) => {
        switch (selector) {
          case '#cardholderName': return mockElements.cardholderName;
          case '#expMonth': return mockElements.expMonth;
          case '#expYear': return mockElements.expYear;
          case '#errors-output': return mockElements.errorsOutput;
          case '#number-container': return mockElements.numberContainer;
          case '#securityCode-container': return mockElements.securityCodeContainer;
          default: return null;
        }
      });

      expect(() => card.showValidation()).not.toThrow();
    });

    test('should implement isValid', () => {
      // Mock the DOM elements used in validateForm
      const mockElements = {
        cardholderName: { value: 'John Doe' },
        expMonth: { value: '12' },
        expYear: { value: '2025' }
      };

      document.querySelector = vi.fn((selector: string) => {
        switch (selector) {
          case '#cardholderName': return mockElements.cardholderName;
          case '#expMonth': return mockElements.expMonth;
          case '#expYear': return mockElements.expYear;
          default: return null;
        }
      });

      // Set the flex fields as valid
      (card as any).flexFieldsValid = {
        number: true,
        securityCode: true
      };

      expect(card.isValid()).toBe(true);
    });

    test('should implement getState', () => {
      // Mock the DOM elements used in getState
      const mockElements = {
        expMonth: { value: '12' },
        expYear: { value: '2025' }
      };

      document.querySelector = vi.fn((selector: string) => {
        switch (selector) {
          case '#expMonth': return mockElements.expMonth;
          case '#expYear': return mockElements.expYear;
          default: return null;
        }
      });

      // Set card brand
      (card as any).cardBrand = 'visa';

      const state = card.getState();
      expect(state).toEqual({
        card: {
          brand: 'visa',
          expiryDate: '12/2025'
        }
      });
    });

    test('should implement isAvailable', async () => {
      const available = await card.isAvailable();
      expect(available).toBe(true);
    });
  });
});