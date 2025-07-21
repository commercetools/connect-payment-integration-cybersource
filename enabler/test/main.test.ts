import { describe, test, expect, beforeEach, vi } from 'vitest';
import { Enabler } from '../src/main';

// Mock the cybersource-payment-enabler module
vi.mock('../src/payment-enabler/cybersource-payment-enabler', () => ({
  CybersourcePaymentEnabler: vi.fn().mockImplementation(() => ({
    init: vi.fn(),
    mount: vi.fn(),
    showPaymentMethods: vi.fn(),
    submit: vi.fn(),
    destroy: vi.fn(),
    getComponent: vi.fn(),
    createSession: vi.fn(),
    isSessionActive: vi.fn(),
    getState: vi.fn(),
    isValid: vi.fn(),
    showValidation: vi.fn(),
    getDropin: vi.fn(),
    getDroopins: vi.fn(),
    getSupportedPaymentComponents: vi.fn()
  }))
}));

describe('main.ts', () => {
  test('should export Enabler', () => {
    expect(Enabler).toBeDefined();
    expect(typeof Enabler).toBe('function');
  });

  test('should create new Enabler instance', () => {
    const enabler = new Enabler();
    expect(enabler).toBeDefined();
  });

  test('should have expected methods available', () => {
    const enabler = new Enabler();
    
    // Check that the mock methods are available
    expect(enabler.init).toBeDefined();
    expect(enabler.mount).toBeDefined();
    expect(enabler.showPaymentMethods).toBeDefined();
    expect(enabler.submit).toBeDefined();
    expect(enabler.destroy).toBeDefined();
    expect(enabler.getComponent).toBeDefined();
    expect(enabler.createSession).toBeDefined();
    expect(enabler.isSessionActive).toBeDefined();
    expect(enabler.getState).toBeDefined();
    expect(enabler.isValid).toBeDefined();
    expect(enabler.showValidation).toBeDefined();
    expect(enabler.getDropin).toBeDefined();
    expect(enabler.getDroopins).toBeDefined();
    expect(enabler.getSupportedPaymentComponents).toBeDefined();
  });

  test('should be able to call methods on Enabler instance', () => {
    const enabler = new Enabler();
    
    // These should not throw errors since they're mocked
    expect(() => enabler.init({})).not.toThrow();
    expect(() => enabler.mount('test-selector')).not.toThrow();
    expect(() => enabler.showPaymentMethods()).not.toThrow();
    expect(() => enabler.submit()).not.toThrow();
    expect(() => enabler.destroy()).not.toThrow();
  });
});