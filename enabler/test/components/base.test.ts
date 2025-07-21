import { describe, test, expect, beforeEach, vi } from 'vitest';
import { BaseComponent } from '../../src/components/base';
import { CybersourcePaymentSDK } from '../../src/cybersource-payment-s-d-k';
import { PaymentMethod } from '../../src/payment-enabler/payment-enabler';
import type { BaseOptions } from '../../src/payment-enabler/cybersource-payment-enabler';
import type { ComponentOptions } from '../../src/payment-enabler/payment-enabler';

// Mock the SDK
vi.mock('../../src/cybersource-payment-s-d-k', () => ({
  CybersourcePaymentSDK: vi.fn().mockImplementation(() => ({
    init: vi.fn(),
    setAuthToken: vi.fn(),
    getSupportedPaymentComponents: vi.fn(),
    createSession: vi.fn(),
    isSessionActive: vi.fn(),
    getCaptureContext: vi.fn(),
    actionProcessPayment: vi.fn()
  }))
}));

// Create a concrete implementation of BaseComponent for testing
class TestComponent extends BaseComponent {
  submit(): void {
    // Test implementation
  }

  mount(selector: string): void {
    // Test implementation
  }
}

describe('BaseComponent', () => {
  let mockSdk: any;
  let baseOptions: BaseOptions;
  let componentOptions: ComponentOptions;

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
      amount: '100.00',
      currency: 'USD',
      country: 'US'
    };
    
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    test('should initialize with provided options', () => {
      const component = new TestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(component.paymentMethod).toBe(PaymentMethod.card);
      expect(component.sdk).toBe(mockSdk);
      expect(component.processorUrl).toBe('https://test-processor.com');
      expect(component.sessionId).toBe('test-session-id');
      expect(component.environment).toBe('test');
      expect(component.onComplete).toBe(baseOptions.onComplete);
      expect(component.onError).toBe(baseOptions.onError);
      expect(component.componentOptions).toBe(componentOptions);
    });

    test('should initialize SDK with processorUrl and sessionId', () => {
      new TestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(mockSdk.init).toHaveBeenCalledWith({
        processorUrl: 'https://test-processor.com',
        sessionId: 'test-session-id'
      });
    });
  });

  describe('abstract methods', () => {
    test('should implement submit method', () => {
      const component = new TestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(() => component.submit()).not.toThrow();
    });

    test('should implement mount method', () => {
      const component = new TestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(() => component.mount('#test-selector')).not.toThrow();
    });
  });

  describe('optional methods', () => {
    test('should have optional methods as undefined by default', () => {
      const component = new TestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(component.showValidation).toBeUndefined();
      expect(component.isValid).toBeUndefined();
      expect(component.getState).toBeUndefined();
      expect(component.isAvailable).toBeUndefined();
    });

    test('should allow optional methods to be implemented', () => {
      class ExtendedTestComponent extends BaseComponent {
        submit(): void {}
        mount(selector: string): void {}
        
        showValidation(): void {
          // Implementation
        }
        
        isValid(): boolean {
          return true;
        }
        
        getState() {
          return {
            card: {
              endDigits: '1234',
              brand: 'visa',
              expiryDate: '12/25'
            }
          };
        }
        
        isAvailable(): Promise<boolean> {
          return Promise.resolve(true);
        }
      }
      
      const component = new ExtendedTestComponent(PaymentMethod.card, baseOptions, componentOptions);
      
      expect(component.showValidation).toBeDefined();
      expect(component.isValid).toBeDefined();
      expect(component.getState).toBeDefined();
      expect(component.isAvailable).toBeDefined();
      
      expect(component.isValid()).toBe(true);
      expect(component.getState()).toEqual({
        card: {
          endDigits: '1234',
          brand: 'visa',
          expiryDate: '12/25'
        }
      });
    });
  });

  describe('protected properties access', () => {
    test('should have access to protected properties', () => {
      class AccessTestComponent extends BaseComponent {
        submit(): void {}
        mount(selector: string): void {}
        
        getProtectedProperties() {
          return {
            paymentMethod: this.paymentMethod,
            sdk: this.sdk,
            processorUrl: this.processorUrl,
            sessionId: this.sessionId,
            environment: this.environment,
            onComplete: this.onComplete,
            onError: this.onError,
            componentOptions: this.componentOptions
          };
        }
      }
      
      const component = new AccessTestComponent(PaymentMethod.card, baseOptions, componentOptions);
      const props = component.getProtectedProperties();
      
      expect(props.paymentMethod).toBe(PaymentMethod.card);
      expect(props.sdk).toBe(mockSdk);
      expect(props.processorUrl).toBe('https://test-processor.com');
      expect(props.sessionId).toBe('test-session-id');
      expect(props.environment).toBe('test');
      expect(props.onComplete).toBe(baseOptions.onComplete);
      expect(props.onError).toBe(baseOptions.onError);
      expect(props.componentOptions).toBe(componentOptions);
    });
  });

  describe('error handling', () => {
    test('should handle onError callback', () => {
      class ErrorTestComponent extends BaseComponent {
        submit(): void {}
        mount(selector: string): void {}
        
        triggerError(error: Error) {
          this.onError(error);
        }
      }
      
      const component = new ErrorTestComponent(PaymentMethod.card, baseOptions, componentOptions);
      const testError = new Error('Test error');
      
      component.triggerError(testError);
      
      expect(baseOptions.onError).toHaveBeenCalledWith(testError);
    });

    test('should handle onComplete callback', () => {
      class CompleteTestComponent extends BaseComponent {
        submit(): void {}
        mount(selector: string): void {}
        
        triggerComplete(result: any) {
          this.onComplete(result);
        }
      }
      
      const component = new CompleteTestComponent(PaymentMethod.card, baseOptions, componentOptions);
      const testResult = { isSuccess: true, paymentReference: 'test-ref' };
      
      component.triggerComplete(testResult);
      
      expect(baseOptions.onComplete).toHaveBeenCalledWith(testResult);
    });
  });
});