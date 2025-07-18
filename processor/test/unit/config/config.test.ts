import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { config, getConfig, type ConfigType } from "../../../src/config/config";

describe("Config", () => {
	let originalEnv: NodeJS.ProcessEnv;

	beforeEach(() => {
		originalEnv = process.env;
		vi.resetModules();
	});

	afterEach(() => {
		process.env = originalEnv;
	});

	describe("default configuration", () => {
		it("should have default values when environment variables are not set", async () => {
			process.env = {};
			vi.resetModules();
			const { config: freshConfig } = await import("../../../src/config/config.js");

			expect(freshConfig).toEqual({
				projectKey: "payment-integration",
				clientId: "xxx",
				clientSecret: "xxx",
				jwksUrl:
					"https://mc-api.europe-west1.gcp.commercetools.com/.well-known/jwks.json",
				jwtIssuer: "https://mc-api.europe-west1.gcp.commercetools.com",
				authUrl: "https://auth.europe-west1.gcp.commercetools.com",
				apiUrl: "https://api.europe-west1.gcp.commercetools.com",
				sessionUrl: "https://session.europe-west1.gcp.commercetools.com/",
				healthCheckTimeout: 5000,
				loggerLevel: "info",
				cybersourceSecretKey: undefined,
				cybersourceKeyId: undefined,
				cyberSourceEnvironment: undefined,
				cybersourceMerchantId: undefined,
				cybersourceTargetOrigin: undefined,
				allowedCardNetworks: "VISA,MASTERCARD,AMEX",
				allowedPaymentTypes: "PANENTRY,CLICKTOPAY,GOOGLEPAY,APPLEPAY",
			});
		});
	});

	describe("environment variable configuration", () => {
		it("should use environment variables when provided", async () => {
			process.env = {
				CTP_PROJECT_KEY: "test-project",
				CTP_CLIENT_ID: "test-client-id",
				CTP_CLIENT_SECRET: "test-client-secret",
				CTP_JWKS_URL: "https://test.jwks.url",
				CTP_JWT_ISSUER: "https://test.jwt.issuer",
				CTP_AUTH_URL: "https://test.auth.url",
				CTP_API_URL: "https://test.api.url",
				CTP_SESSION_URL: "https://test.session.url",
				HEALTH_CHECK_TIMEOUT: "10000",
				LOGGER_LEVEL: "debug",
				CYBERSOURCE_SECRET_KEY: "test-secret-key",
				CYBERSOURCE_KEY_ID: "test-key-id",
				CYBERSOURCE_ENVIRONMENT: "production",
				CYBERSOURCE_MERCHANT_ID: "test-merchant-id",
				CYBERSOURCE_TARGET_ORIGIN: "test.origin.com",
				ALLOWED_CARD_NETWORKS: "VISA,MASTERCARD",
				ALLOWED_PAYMENT_TYPES: "PANENTRY,GOOGLEPAY",
			};

			vi.resetModules();
			const { config: freshConfig } = await import("../../../src/config/config.js");

			expect(freshConfig).toEqual({
				projectKey: "test-project",
				clientId: "test-client-id",
				clientSecret: "test-client-secret",
				jwksUrl: "https://test.jwks.url",
				jwtIssuer: "https://test.jwt.issuer",
				authUrl: "https://test.auth.url",
				apiUrl: "https://test.api.url",
				sessionUrl: "https://test.session.url",
				healthCheckTimeout: 10000,
				loggerLevel: "debug",
				cybersourceSecretKey: "test-secret-key",
				cybersourceKeyId: "test-key-id",
				cyberSourceEnvironment: "production",
				cybersourceMerchantId: "test-merchant-id",
				cybersourceTargetOrigin: "test.origin.com",
				allowedCardNetworks: "VISA,MASTERCARD",
				allowedPaymentTypes: "PANENTRY,GOOGLEPAY",
			});
		});

		it("should parse HEALTH_CHECK_TIMEOUT as integer", async () => {
			process.env = {
				HEALTH_CHECK_TIMEOUT: "15000",
			};

			vi.resetModules();
			const { config: freshConfig } = await import("../../../src/config/config.js");

			expect(freshConfig.healthCheckTimeout).toBe(15000);
			expect(typeof freshConfig.healthCheckTimeout).toBe("number");
		});

		it("should handle invalid HEALTH_CHECK_TIMEOUT gracefully", async () => {
			process.env = {
				HEALTH_CHECK_TIMEOUT: "invalid-number",
			};

			vi.resetModules();
			const { config: freshConfig } = await import("../../../src/config/config.js");

			expect(freshConfig.healthCheckTimeout).toBeNaN();
		});
	});

	describe("getConfig", () => {
		it("should return the config object", () => {
			const result = getConfig();
			expect(result).toBe(config);
		});

		it("should return consistent config object on multiple calls", () => {
			const result1 = getConfig();
			const result2 = getConfig();
			expect(result1).toBe(result2);
		});
	});

	describe("config type", () => {
		it("should have correct type definition", () => {
			const testConfig: ConfigType = {
				projectKey: "test",
				clientId: "test",
				clientSecret: "test",
				jwksUrl: "test",
				jwtIssuer: "test",
				authUrl: "test",
				apiUrl: "test",
				sessionUrl: "test",
				healthCheckTimeout: 5000,
				loggerLevel: "info",
				cybersourceSecretKey: "test",
				cybersourceKeyId: "test",
				cyberSourceEnvironment: "test",
				cybersourceMerchantId: "test",
				cybersourceTargetOrigin: "test",
				allowedCardNetworks: "test",
				allowedPaymentTypes: "test",
			};

			expect(testConfig).toBeDefined();
		});
	});

	describe("commercetools configuration", () => {
		it("should have all required commercetools fields", () => {
			const requiredFields = [
				"projectKey",
				"clientId",
				"clientSecret",
				"jwksUrl",
				"jwtIssuer",
				"authUrl",
				"apiUrl",
				"sessionUrl",
			];

			const configKeys = Object.keys(config);
			requiredFields.forEach((field) => {
				expect(configKeys).toContain(field);
			});
		});
	});

	describe("cybersource configuration", () => {
		it("should have all cybersource fields", () => {
			const cybersourceFields = [
				"cybersourceSecretKey",
				"cybersourceKeyId",
				"cyberSourceEnvironment",
				"cybersourceMerchantId",
				"cybersourceTargetOrigin",
			];

			const configKeys = Object.keys(config);
			cybersourceFields.forEach((field) => {
				expect(configKeys).toContain(field);
			});
		});

		it("should have payment configuration fields", () => {
			expect(config).toHaveProperty("allowedCardNetworks");
			expect(config).toHaveProperty("allowedPaymentTypes");
		});
	});

	describe("application configuration", () => {
		it("should have application-specific fields", () => {
			expect(config).toHaveProperty("healthCheckTimeout");
			expect(config).toHaveProperty("loggerLevel");
		});

		it("should have valid default logger level", () => {
			expect(config.loggerLevel).toBe("info");
		});

		it("should have valid default health check timeout", () => {
			expect(config.healthCheckTimeout).toBe(5000);
			expect(typeof config.healthCheckTimeout).toBe("number");
		});
	});
});