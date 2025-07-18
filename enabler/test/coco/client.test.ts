import { describe, test, expect, beforeEach, vi } from 'vitest';
import { ctpClient } from '../../src/coco/client';

// Mock the commercetools modules
vi.mock('@commercetools/ts-client', () => ({
  ClientBuilder: vi.fn().mockImplementation(() => ({
    withProjectKey: vi.fn().mockReturnThis(),
    withClientCredentialsFlow: vi.fn().mockReturnThis(),
    withHttpMiddleware: vi.fn().mockReturnThis(),
    withLoggerMiddleware: vi.fn().mockReturnThis(),
    build: vi.fn().mockReturnValue({
      execute: vi.fn(),
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn()
    })
  }))
}));

vi.mock('@commercetools/platform-sdk', () => ({
  createApiBuilderFromCtpClient: vi.fn().mockReturnValue({
    withProjectKey: vi.fn().mockReturnValue({
      carts: vi.fn(),
      products: vi.fn(),
      customers: vi.fn(),
      orders: vi.fn()
    })
  })
}));

describe('client.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock environment variables
    vi.stubEnv('VITE_CTP_PROJECT_KEY', 'test-project');
    vi.stubEnv('VITE_CTP_AUTH_URL', 'https://auth.commercetools.com');
    vi.stubEnv('VITE_CTP_CLIENT_ID', 'test-client-id');
    vi.stubEnv('VITE_CTP_CLIENT_SECRET', 'test-client-secret');
    vi.stubEnv('VITE_CTP_API_URL', 'https://api.commercetools.com');
  });

  describe('ctpClient', () => {
    test('should be defined', () => {
      expect(ctpClient).toBeDefined();
    });

    test('should have expected methods', () => {
      expect(ctpClient.execute).toBeDefined();
      expect(ctpClient.get).toBeDefined();
      expect(ctpClient.post).toBeDefined();
      expect(ctpClient.put).toBeDefined();
      expect(ctpClient.delete).toBeDefined();
    });
  });

  describe('integration', () => {
    test('should export working client instance', () => {
      expect(ctpClient).toBeDefined();
      expect(typeof ctpClient.execute).toBe('function');
    });
  });
});