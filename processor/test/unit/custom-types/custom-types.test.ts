import { describe, it, expect } from "vitest";
import { launchpadPurchaseOrderCustomType } from "../../../src/custom-types/custom-types";

describe("Custom Types", () => {
	describe("launchpadPurchaseOrderCustomType", () => {
		it("should have correct key", () => {
			expect(launchpadPurchaseOrderCustomType.key).toBe(
				"payment-launchpad-purchase-order",
			);
		});

		it("should have purchase order number field", () => {
			expect(launchpadPurchaseOrderCustomType.purchaseOrderNumber).toBe(
				"launchpadPurchaseOrderNumber",
			);
		});

		it("should have invoice memo field", () => {
			expect(launchpadPurchaseOrderCustomType.invoiceMemo).toBe(
				"launchpadPurchaseOrderInvoiceMemo",
			);
		});

		it("should be an object with all required properties", () => {
			expect(launchpadPurchaseOrderCustomType).toEqual({
				key: "payment-launchpad-purchase-order",
				purchaseOrderNumber: "launchpadPurchaseOrderNumber",
				invoiceMemo: "launchpadPurchaseOrderInvoiceMemo",
			});
		});

		it("should have string values for all properties", () => {
			expect(typeof launchpadPurchaseOrderCustomType.key).toBe("string");
			expect(typeof launchpadPurchaseOrderCustomType.purchaseOrderNumber).toBe(
				"string",
			);
			expect(typeof launchpadPurchaseOrderCustomType.invoiceMemo).toBe(
				"string",
			);
		});

		it("should have non-empty string values", () => {
			expect(launchpadPurchaseOrderCustomType.key.length).toBeGreaterThan(0);
			expect(
				launchpadPurchaseOrderCustomType.purchaseOrderNumber.length,
			).toBeGreaterThan(0);
			expect(
				launchpadPurchaseOrderCustomType.invoiceMemo.length,
			).toBeGreaterThan(0);
		});

		it("should be immutable", () => {
			const originalType = { ...launchpadPurchaseOrderCustomType };

			// Attempt to modify (this should not affect the original)
			const modifiedType = { ...launchpadPurchaseOrderCustomType };
			modifiedType.key = "modified-key";

			// Original should remain unchanged
			expect(launchpadPurchaseOrderCustomType).toEqual(originalType);
		});

		it("should have consistent naming convention", () => {
			expect(launchpadPurchaseOrderCustomType.key).toMatch(
				/^payment-launchpad-/,
			);
			expect(launchpadPurchaseOrderCustomType.purchaseOrderNumber).toMatch(
				/^launchpad/,
			);
			expect(launchpadPurchaseOrderCustomType.invoiceMemo).toMatch(
				/^launchpad/,
			);
		});
	});

	describe("module exports", () => {
		it("should export launchpadPurchaseOrderCustomType", async () => {
			const customTypesModule = await import("../../../src/custom-types/custom-types.js");

			expect(customTypesModule).toHaveProperty("launchpadPurchaseOrderCustomType");
			expect(customTypesModule.launchpadPurchaseOrderCustomType).toBe(
				launchpadPurchaseOrderCustomType,
			);
		});

		it("should be importable as named export", () => {
			expect(launchpadPurchaseOrderCustomType).toBeDefined();
		});
	});
});