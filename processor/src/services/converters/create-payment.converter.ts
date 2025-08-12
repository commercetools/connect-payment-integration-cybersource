import type { Cart } from "@commercetools/platform-sdk";
import { ErrorRequiredField } from "@commercetools/connect-payments-sdk";
import type {
	CartWithValidBilling,
	CartWithValidShipping,
} from "../../dtos/cybersource/cybersource-payment.dto";

export class CreatePaymentConverter {
	/**
	 * Validates that the cart has all required billing information
	 * @throws Error if billing information is missing or incomplete
	 */
	public validateBillingInformation(
		cart: Cart,
	): asserts cart is CartWithValidBilling {
		if (!cart.billingAddress) {
			throw new ErrorRequiredField("billingAddress", {
				fields: {
					message: "Billing address is required for payment processing",
				},
			});
		}

		const requiredFields = [
			{ field: "firstName", name: "First name" },
			{ field: "lastName", name: "Last name" },
			{ field: "streetName", name: "Street address" },
			{ field: "city", name: "City" },
			{ field: "country", name: "Country" },
			{ field: "email", name: "Email" },
		];

		const missingFields: string[] = [];

		for (const { field, name } of requiredFields) {
			if (!cart.billingAddress[field as keyof typeof cart.billingAddress]) {
				missingFields.push(name);
			}
		}

		if (missingFields.length > 0) {
			const firstMissingField =
				requiredFields.find(({ name }) => missingFields.includes(name))
					?.field || "billing_field";

			throw new ErrorRequiredField(firstMissingField, {
				fields: {
					message: `Missing required billing information: ${missingFields.join(", ")}`,
					missingFields,
				},
			});
		}
	}

	/**
	 * Converts cart billing address to CyberSource billTo format
	 */
	public convertBillingAddress(cart: Cart): {
		firstName: string;
		lastName: string;
		address1: string;
		locality: string;
		administrativeArea?: string;
		postalCode?: string;
		country: string;
		email: string;
		phoneNumber?: string;
	} {
		// Validate first - this ensures billingAddress is not null
		this.validateBillingInformation(cart);

		const billingAddress = cart.billingAddress;

		return {
			firstName: billingAddress.firstName,
			lastName: billingAddress.lastName,
			address1: billingAddress.streetName,
			locality: billingAddress.city,
			...(billingAddress.state && { administrativeArea: billingAddress.state }),
			...(billingAddress.postalCode && {
				postalCode: billingAddress.postalCode,
			}),
			country: billingAddress.country,
			email: billingAddress.email,
			...(billingAddress.phone && { phoneNumber: billingAddress.phone }),
		};
	}

	/**
	 * Validates that shipping address has required fields if present
	 * @throws Error if shipping address exists but is incomplete
	 */
	public validateShippingAddress(
		cart: Cart,
	): asserts cart is CartWithValidShipping {
		if (!cart.shippingAddress) {
			throw new ErrorRequiredField("shippingAddress", {
				fields: {
					message:
						"This method should only be called when shipping address exists",
				},
			});
		}

		const requiredFields = [
			{ field: "firstName", name: "First name" },
			{ field: "lastName", name: "Last name" },
			{ field: "streetName", name: "Street address" },
			{ field: "city", name: "City" },
			{ field: "country", name: "Country" },
		];

		const missingFields: string[] = [];

		for (const { field, name } of requiredFields) {
			if (!cart.shippingAddress[field as keyof typeof cart.shippingAddress]) {
				missingFields.push(name);
			}
		}

		if (missingFields.length > 0) {
			const firstMissingField =
				requiredFields.find(({ name }) => missingFields.includes(name))
					?.field || "shipping_field";

			throw new ErrorRequiredField(firstMissingField, {
				fields: {
					message: `Missing required shipping information: ${missingFields.join(", ")}`,
					missingFields,
				},
			});
		}
	}

	/**
	 * Converts cart shipping address to CyberSource shipTo format
	 */
	public convertShippingAddress(cart: Cart):
		| {
				firstName: string;
				lastName: string;
				address1: string;
				locality: string;
				administrativeArea?: string;
				postalCode?: string;
				country: string;
				phoneNumber?: string;
		  }
		| undefined {
		if (!cart.shippingAddress) {
			return undefined;
		}

		// Validate shipping address has required fields
		this.validateShippingAddress(cart);

		const shippingAddress = cart.shippingAddress;

		return {
			firstName: shippingAddress.firstName,
			lastName: shippingAddress.lastName,
			address1: shippingAddress.streetName,
			locality: shippingAddress.city,
			...(shippingAddress.state && {
				administrativeArea: shippingAddress.state,
			}),
			...(shippingAddress.postalCode && {
				postalCode: shippingAddress.postalCode,
			}),
			country: shippingAddress.country,
			...(shippingAddress.phone && {
				phoneNumber: shippingAddress.phone,
			}),
		};
	}

	/**
	 * Gets the country code from cart with fallback logic
	 */
	public getCountryCode(cart: Cart): string {
		const country =
			cart.billingAddress?.country ||
			cart.shippingAddress?.country ||
			cart.country;

		if (!country) {
			throw new ErrorRequiredField("country", {
				fields: {
					message:
						"Country is required for payment processing but not found in cart",
				},
			});
		}

		return country;
	}
}
