import client from "./client";

// Constants for storage keys
const CART_ID_KEY = "ct_cart_id";
const CART_VERSION_KEY = "ct_cart_version";

/**
 * Creates a new cart in commercetools
 */
export const createCart = async (currency: string, country: string, amount?: number) => {
    try {
        const cartDraft = {
            currency,
            country,
            taxMode: "Platform",
            inventoryMode: "ReserveOnOrder",
            ...(amount && {
                totalPrice: {
                    currencyCode: currency,
                    centAmount: Math.round(amount * 100)
                }
            }),
        };

        const response = await client.carts().post({
            body: cartDraft,
        }).execute();

        // Store the cart ID and version in sessionStorage
        sessionStorage.setItem(CART_ID_KEY, response.body.id);
        sessionStorage.setItem(CART_VERSION_KEY, response.body.version.toString());

        return response.body;
    } catch (error) {
        console.error("Error creating cart:", error);
        throw error;
    }
};

/**
 * Retrieves the current cart from commercetools
 */
export const getCart = async () => {
    const cartId = sessionStorage.getItem(CART_ID_KEY);

    if (!cartId) {
        throw new Error("No cart found in session. Please create a cart first.");
    }

    try {
        const response = await client.carts().withId({
            ID: cartId,
        }).get().execute();

        // Update the stored version
        sessionStorage.setItem(CART_VERSION_KEY, response.body.version.toString());

        return response.body;
    } catch (error) {
        // If the cart doesn't exist anymore (e.g., it was deleted or expired),
        // clear the session storage
        if (error.statusCode === 404) {
            sessionStorage.removeItem(CART_ID_KEY);
            sessionStorage.removeItem(CART_VERSION_KEY);
            throw new Error("Cart not found. It may have expired. Please create a new cart.");
        }

        console.error("Error getting cart:", error);
        throw error;
    }
};

/**
 * Adds a line item to the cart
 */
export const addLineItem = async (productId: string, variantId: number = 1, quantity: number = 1) => {
    const cartId = sessionStorage.getItem(CART_ID_KEY);
    const cartVersion = sessionStorage.getItem(CART_VERSION_KEY);

    if (!cartId || !cartVersion) {
        throw new Error("No cart found in session. Please create a cart first.");
    }

    try {
        const response = await client.carts().withId({
            ID: cartId,
        }).post({
            body: {
                version: parseInt(cartVersion),
                actions: [
                    {
                        action: "addLineItem",
                        productId,
                        variantId,
                        quantity
                    }
                ]
            },
        }).execute();

        // Update the stored version
        sessionStorage.setItem(CART_VERSION_KEY, response.body.version.toString());

        return response.body;
    } catch (error) {
        console.error("Error adding line item:", error);

        if (error.statusCode === 409) {
            try {
                await getCart();
                return addLineItem(productId, variantId, quantity);
            } catch (refreshError) {
                console.error("Error refreshing cart:", refreshError);
                throw refreshError;
            }
        }

        throw error;
    }
};

/**
 * Checks if there's a cart in the current session
 */
export const hasCart = () => {
    return !!sessionStorage.getItem(CART_ID_KEY);
};

/**
 * Gets the current cart ID from session
 */
export const getCurrentCartId = () => {
    return sessionStorage.getItem(CART_ID_KEY);
};

/**
 * Gets the current cart version from session
 */
export const getCurrentCartVersion = () => {
    const version = sessionStorage.getItem(CART_VERSION_KEY);
    return version ? parseInt(version) : undefined;
};

/**
 * Clears the cart from session storage
 */
export const clearCart = () => {
    sessionStorage.removeItem(CART_ID_KEY);
    sessionStorage.removeItem(CART_VERSION_KEY);
}; 