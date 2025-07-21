import { describe, test, expect, beforeEach, vi } from 'vitest';
import {
  createCart,
  getCart,
  addLineItem,
  hasCart,
  getCurrentCartId,
  getCurrentCartVersion,
  clearCart
} from '../../src/coco/cart';

vi.mock('../../src/coco/client', () => ({
  default: {
    carts: vi.fn().mockReturnValue({
      post: vi.fn().mockReturnValue({
        execute: vi.fn()
      }),
      withId: vi.fn().mockReturnValue({
        get: vi.fn().mockReturnValue({
          execute: vi.fn()
        }),
        post: vi.fn().mockReturnValue({
          execute: vi.fn()
        })
      })
    })
  }
}));

// Get reference to the mocked client
import client from '../../src/coco/client';
const mockClient = vi.mocked(client);

// Mock sessionStorage
const mockSessionStorage = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn()
};

Object.defineProperty(global, 'sessionStorage', {
  value: mockSessionStorage,
  writable: true
});

// Mock console.error to avoid noise in tests
const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

describe('cart.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConsoleError.mockClear();
  });

  describe('createCart', () => {
    test('should create cart successfully', async () => {
      const mockCartResponse = {
        body: {
          id: 'cart-123',
          version: 1,
          currency: 'USD',
          country: 'US'
        }
      };

      const mockCartPost = vi.fn().mockReturnValue({ execute: vi.fn().mockResolvedValue(mockCartResponse) });
      mockClient.carts.mockReturnValue({ post: mockCartPost, withId: vi.fn() });

      const result = await createCart('USD', 'US');

      expect(mockCartPost).toHaveBeenCalledWith({
        body: {
          currency: 'USD',
          country: 'US',
          taxMode: 'Platform',
          inventoryMode: 'ReserveOnOrder'
        }
      });

      expect(mockSessionStorage.setItem).toHaveBeenCalledWith('ct_cart_id', 'cart-123');
      expect(mockSessionStorage.setItem).toHaveBeenCalledWith('ct_cart_version', '1');
      expect(result).toBe(mockCartResponse.body);
    });

    test('should create cart with amount', async () => {
      const mockCartResponse = {
        body: {
          id: 'cart-123',
          version: 1,
          currency: 'USD',
          country: 'US'
        }
      };

      const mockCartPost = vi.fn().mockReturnValue({ execute: vi.fn().mockResolvedValue(mockCartResponse) });
      mockClient.carts.mockReturnValue({ post: mockCartPost, withId: vi.fn() });

      await createCart('USD', 'US', 100.50);

      expect(mockCartPost).toHaveBeenCalledWith({
        body: {
          currency: 'USD',
          country: 'US',
          taxMode: 'Platform',
          inventoryMode: 'ReserveOnOrder',
          totalPrice: {
            currencyCode: 'USD',
            centAmount: 10050
          }
        }
      });
    });

    test('should handle cart creation error', async () => {
      const error = new Error('Cart creation failed');
      const mockCartPost = vi.fn().mockReturnValue({ execute: vi.fn().mockRejectedValue(error) });
      mockClient.carts.mockReturnValue({ post: mockCartPost, withId: vi.fn() });

      await expect(createCart('USD', 'US')).rejects.toThrow('Cart creation failed');
      expect(mockConsoleError).toHaveBeenCalledWith('Error creating cart:', error);
    });
  });

  describe('getCart', () => {
    test('should get cart successfully', async () => {
      const mockCartResponse = {
        body: {
          id: 'cart-123',
          version: 2,
          currency: 'USD',
          country: 'US'
        }
      };

      mockSessionStorage.getItem.mockReturnValue('cart-123');
      
      const mockCartGet = vi.fn().mockReturnValue({ execute: vi.fn().mockResolvedValue(mockCartResponse) });
      const mockCartWithId = vi.fn().mockReturnValue({ get: mockCartGet, post: vi.fn() });
      mockClient.carts.mockReturnValue({ post: vi.fn(), withId: mockCartWithId });

      const result = await getCart();

      expect(mockCartWithId).toHaveBeenCalledWith({ ID: 'cart-123' });
      expect(mockSessionStorage.setItem).toHaveBeenCalledWith('ct_cart_version', '2');
      expect(result).toBe(mockCartResponse.body);
    });

    test('should throw error when no cart in session', async () => {
      mockSessionStorage.getItem.mockReturnValue(null);

      await expect(getCart()).rejects.toThrow('No cart found in session. Please create a cart first.');
    });
  });

  describe('hasCart', () => {
    test('should return true when cart exists in session', () => {
      mockSessionStorage.getItem.mockReturnValue('cart-123');

      const result = hasCart();

      expect(result).toBe(true);
      expect(mockSessionStorage.getItem).toHaveBeenCalledWith('ct_cart_id');
    });

    test('should return false when no cart in session', () => {
      mockSessionStorage.getItem.mockReturnValue(null);

      const result = hasCart();

      expect(result).toBe(false);
    });
  });

  describe('getCurrentCartId', () => {
    test('should return cart ID from session', () => {
      mockSessionStorage.getItem.mockReturnValue('cart-123');

      const result = getCurrentCartId();

      expect(result).toBe('cart-123');
      expect(mockSessionStorage.getItem).toHaveBeenCalledWith('ct_cart_id');
    });

    test('should return null when no cart in session', () => {
      mockSessionStorage.getItem.mockReturnValue(null);

      const result = getCurrentCartId();

      expect(result).toBeNull();
    });
  });

  describe('getCurrentCartVersion', () => {
    test('should return cart version as number', () => {
      mockSessionStorage.getItem.mockReturnValue('5');

      const result = getCurrentCartVersion();

      expect(result).toBe(5);
      expect(mockSessionStorage.getItem).toHaveBeenCalledWith('ct_cart_version');
    });

    test('should return undefined when no version in session', () => {
      mockSessionStorage.getItem.mockReturnValue(null);

      const result = getCurrentCartVersion();

      expect(result).toBeUndefined();
    });
  });

  describe('clearCart', () => {
    test('should clear cart from session', () => {
      clearCart();

      expect(mockSessionStorage.removeItem).toHaveBeenCalledWith('ct_cart_id');
      expect(mockSessionStorage.removeItem).toHaveBeenCalledWith('ct_cart_version');
    });
  });
});