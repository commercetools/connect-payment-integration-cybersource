import { describe, test, expect, beforeEach, vi } from 'vitest';
import { getProducts } from '../../src/coco/products';

// Mock the client
const mockClient = {
  products: vi.fn().mockReturnValue({
    get: vi.fn().mockReturnValue({
      execute: vi.fn()
    })
  })
};

vi.mock('../../src/coco/client', () => ({
  default: mockClient
}));

// Mock console methods to avoid noise in tests
const mockConsoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});
const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

describe('products.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConsoleLog.mockClear();
    mockConsoleError.mockClear();
  });

  describe('getProducts', () => {
    test('should fetch products successfully', async () => {
      const mockProductsResponse = {
        body: {
          count: 2,
          results: [
            {
              id: 'product-1',
              name: { 'en-US': 'Test Product 1' },
              productType: { id: 'product-type-1' },
              masterVariant: {
                id: 1,
                prices: [
                  {
                    value: { centAmount: 1000, currencyCode: 'USD' },
                    country: 'US'
                  }
                ]
              }
            },
            {
              id: 'product-2',
              name: { 'en-US': 'Test Product 2' },
              productType: { id: 'product-type-2' },
              masterVariant: {
                id: 1,
                prices: [
                  {
                    value: { centAmount: 2000, currencyCode: 'USD' },
                    country: 'US'
                  }
                ]
              }
            }
          ]
        }
      };

      mockClient.products().get().execute.mockResolvedValue(mockProductsResponse);

      const result = await getProducts();

      expect(mockClient.products().get).toHaveBeenCalledWith({
        queryArgs: {
          priceCurrency: 'USD',
          priceCountry: 'US',
          localeProjection: 'en-US',
          limit: 10
        }
      });

      expect(result).toEqual(mockProductsResponse.body.results);
      expect(mockConsoleLog).toHaveBeenCalledWith('Products fetched:', 2);
    });

    test('should handle empty products response', async () => {
      const mockEmptyResponse = {
        body: {
          count: 0,
          results: []
        }
      };

      mockClient.products().get().execute.mockResolvedValue(mockEmptyResponse);

      const result = await getProducts();

      expect(result).toEqual([]);
      expect(mockConsoleLog).toHaveBeenCalledWith('Products fetched:', 0);
    });

    test('should handle unexpected response structure', async () => {
      const mockUnexpectedResponse = {
        body: {
          // Missing results property
          count: 5
        }
      };

      mockClient.products().get().execute.mockResolvedValue(mockUnexpectedResponse);

      const result = await getProducts();

      expect(result).toEqual([]);
      expect(mockConsoleError).toHaveBeenCalledWith('Unexpected response structure:', mockUnexpectedResponse.body);
    });

    test('should handle API errors', async () => {
      const apiError = new Error('API request failed');
      mockClient.products().get().execute.mockRejectedValue(apiError);

      await expect(getProducts()).rejects.toThrow('API request failed');
      expect(mockConsoleError).toHaveBeenCalledWith('Error fetching products:', apiError);
    });
  });
});