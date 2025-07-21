import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import axios from "axios";
import {
	CybersourceClient,
	CybersourceError,
	type CybersourceConfig,
} from "../../../src/config/cybersource.client";

vi.mock("axios");
const mockedAxios = vi.mocked(axios);

describe("CybersourceClient", () => {
	let client: CybersourceClient;
	let mockAxiosInstance: any;
	let config: CybersourceConfig;

	beforeEach(() => {
		vi.clearAllMocks();

		config = {
			merchantId: "test-merchant-id",
			cybersourceKeyId: "test-key-id",
			cybersourceSecretKey: "dGVzdC1zZWNyZXQta2V5", // Base64 encoded "test-secret-key"
			environment: "test",
		};

		mockAxiosInstance = {
			get: vi.fn(),
			post: vi.fn(),
			put: vi.fn(),
			delete: vi.fn(),
			interceptors: {
				request: {
					use: vi.fn(),
				},
				response: {
					use: vi.fn(),
				},
			},
		};

		mockedAxios.create.mockReturnValue(mockAxiosInstance);
		mockedAxios.isAxiosError.mockReturnValue(false);

		client = new CybersourceClient(config);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("constructor", () => {
		it("should create axios instance with test baseURL", () => {
			expect(mockedAxios.create).toHaveBeenCalledWith({
				baseURL: "https://apitest.cybersource.com",
				timeout: 30000,
			});
		});

		it("should create axios instance with production baseURL", () => {
			vi.clearAllMocks();
			mockedAxios.create.mockReturnValue(mockAxiosInstance);

			const prodConfig = { ...config, environment: "production" };
			new CybersourceClient(prodConfig);

			expect(mockedAxios.create).toHaveBeenCalledWith({
				baseURL: "https://api.cybersource.com",
				timeout: 30000,
			});
		});

		it("should set up request and response interceptors", () => {
			expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalled();
			expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalled();
		});

		it("should handle case-insensitive environment", () => {
			vi.clearAllMocks();
			mockedAxios.create.mockReturnValue(mockAxiosInstance);

			const prodConfig = { ...config, environment: "PRODUCTION" };
			new CybersourceClient(prodConfig);

			expect(mockedAxios.create).toHaveBeenCalledWith({
				baseURL: "https://api.cybersource.com",
				timeout: 30000,
			});
		});
	});

	describe("HTTP methods", () => {
		const mockResponse = {
			status: 200,
			headers: { "content-type": "application/json" },
			data: { id: "test-response" },
		};

		describe("get", () => {
			it("should make GET request and return formatted response", async () => {
				mockAxiosInstance.get.mockResolvedValue(mockResponse);

				const result = await client.get("/test-endpoint");

				expect(mockAxiosInstance.get).toHaveBeenCalledWith(
					"/test-endpoint",
					undefined,
				);
				expect(result).toEqual({
					statusCode: 200,
					headers: { "content-type": ["application/json"] },
					message: "Success",
					data: { id: "test-response" },
				});
			});

			it("should handle GET request with config", async () => {
				mockAxiosInstance.get.mockResolvedValue(mockResponse);
				const requestConfig = { params: { test: "value" } };

				await client.get("/test-endpoint", requestConfig);

				expect(mockAxiosInstance.get).toHaveBeenCalledWith(
					"/test-endpoint",
					requestConfig,
				);
			});

			it("should handle GET request errors", async () => {
				const error = new Error("Network error");
				mockAxiosInstance.get.mockRejectedValue(error);

				await expect(client.get("/test-endpoint")).rejects.toThrow(
					CybersourceError,
				);
			});
		});

		describe("post", () => {
			it("should make POST request and return formatted response", async () => {
				mockAxiosInstance.post.mockResolvedValue(mockResponse);
				const requestData = { test: "data" };

				const result = await client.post("/test-endpoint", requestData);

				expect(mockAxiosInstance.post).toHaveBeenCalledWith(
					"/test-endpoint",
					requestData,
					undefined,
				);
				expect(result).toEqual({
					statusCode: 200,
					headers: { "content-type": ["application/json"] },
					message: "Success",
					data: { id: "test-response" },
				});
			});

			it("should handle POST request with config", async () => {
				mockAxiosInstance.post.mockResolvedValue(mockResponse);
				const requestData = { test: "data" };
				const requestConfig = { headers: { "custom-header": "value" } };

				await client.post("/test-endpoint", requestData, requestConfig);

				expect(mockAxiosInstance.post).toHaveBeenCalledWith(
					"/test-endpoint",
					requestData,
					requestConfig,
				);
			});
		});

		describe("put", () => {
			it("should make PUT request and return formatted response", async () => {
				mockAxiosInstance.put.mockResolvedValue(mockResponse);
				const requestData = { test: "data" };

				const result = await client.put("/test-endpoint", requestData);

				expect(mockAxiosInstance.put).toHaveBeenCalledWith(
					"/test-endpoint",
					requestData,
					undefined,
				);
				expect(result).toEqual({
					statusCode: 200,
					headers: { "content-type": ["application/json"] },
					message: "Success",
					data: { id: "test-response" },
				});
			});
		});

		describe("delete", () => {
			it("should make DELETE request and return formatted response", async () => {
				mockAxiosInstance.delete.mockResolvedValue(mockResponse);

				const result = await client.delete("/test-endpoint");

				expect(mockAxiosInstance.delete).toHaveBeenCalledWith(
					"/test-endpoint",
					undefined,
				);
				expect(result).toEqual({
					statusCode: 200,
					headers: { "content-type": ["application/json"] },
					message: "Success",
					data: { id: "test-response" },
				});
			});
		});
	});

	describe("error handling", () => {
		it("should handle CybersourceError", async () => {
			const cybersourceError = new CybersourceError(
				"Custom error",
				400,
				"CUSTOM_CODE",
			);
			mockAxiosInstance.get.mockRejectedValue(cybersourceError);

			await expect(client.get("/test")).rejects.toThrow(CybersourceError);
			await expect(client.get("/test")).rejects.toThrow("Custom error");
		});

		it("should handle axios errors", async () => {
			const axiosError = {
				response: {
					status: 400,
					data: {
						message: "Bad Request",
						code: "INVALID_REQUEST",
					},
				},
			};

			mockedAxios.isAxiosError.mockReturnValue(true);
			mockAxiosInstance.get.mockRejectedValue(axiosError);

			await expect(client.get("/test")).rejects.toThrow(CybersourceError);
		});

		it("should handle unexpected errors", async () => {
			const unexpectedError = new Error("Unexpected error");
			mockAxiosInstance.get.mockRejectedValue(unexpectedError);

			await expect(client.get("/test")).rejects.toThrow(CybersourceError);
		});
	});

	describe("header creation", () => {
		it("should create proper headers for GET request", async () => {
			// We'll test this through the request interceptor
			const requestInterceptor = mockAxiosInstance.interceptors.request.use.mock
				.calls[0][0];

			const mockConfig = {
				url: "/test",
				baseURL: "https://apitest.cybersource.com",
				method: "GET",
				headers: {},
			};

			const result = requestInterceptor(mockConfig);

			await expect(result).resolves.toMatchObject({
				headers: expect.objectContaining({
					"v-c-merchant-id": "test-merchant-id",
					Date: expect.any(String),
					Host: expect.any(String),
					Signature: expect.stringContaining("keyid="),
				}),
			});
		});

		it("should create proper headers for POST request with data", async () => {
			const requestInterceptor = mockAxiosInstance.interceptors.request.use.mock
				.calls[0][0];

			const mockConfig = {
				url: "/test",
				baseURL: "https://apitest.cybersource.com",
				method: "POST",
				data: { test: "data" },
				headers: {},
			};

			const result = requestInterceptor(mockConfig);

			await expect(result).resolves.toMatchObject({
				headers: expect.objectContaining({
					"v-c-merchant-id": "test-merchant-id",
					Date: expect.any(String),
					Host: expect.any(String),
					Signature: expect.stringContaining("keyid="),
					Digest: expect.stringContaining("SHA-256="),
					"Content-Type": "application/json",
				}),
			});
		});

		it("should handle JSON stringify errors", async () => {
			const requestInterceptor = mockAxiosInstance.interceptors.request.use.mock
				.calls[0][0];

			// Create circular reference to cause JSON.stringify to fail
			const circularData: any = { test: "data" };
			circularData.circular = circularData;

			const mockConfig = {
				url: "/test",
				baseURL: "https://apitest.cybersource.com",
				method: "POST",
				data: circularData,
				headers: {},
			};

			await expect(() => requestInterceptor(mockConfig)).rejects.toThrow(
				CybersourceError,
			);
		});
	});

	describe("response header conversion", () => {
		it("should convert axios headers to API headers format", async () => {
			const mockResponseWithHeaders = {
				status: 200,
				headers: {
					"content-type": "application/json",
					"x-custom-header": "custom-value",
					"x-array-header": ["value1", "value2"],
				},
				data: { test: "data" },
			};

			mockAxiosInstance.get.mockResolvedValue(mockResponseWithHeaders);

			const result = await client.get("/test");

			expect(result.headers).toEqual({
				"content-type": ["application/json"],
				"x-custom-header": ["custom-value"],
				"x-array-header": ["value1", "value2"],
			});
		});
	});
});

describe("CybersourceError", () => {
	it("should create error with message only", () => {
		const error = new CybersourceError("Test error");

		expect(error.message).toBe("Test error");
		expect(error.name).toBe("CybersourceError");
		expect(error.statusCode).toBeUndefined();
		expect(error.code).toBeUndefined();
		expect(error.details).toBeUndefined();
	});

	it("should create error with all properties", () => {
		const details = { field: "value" };
		const error = new CybersourceError(
			"Test error",
			400,
			"TEST_CODE",
			details,
		);

		expect(error.message).toBe("Test error");
		expect(error.name).toBe("CybersourceError");
		expect(error.statusCode).toBe(400);
		expect(error.code).toBe("TEST_CODE");
		expect(error.details).toBe(details);
	});

	it("should extend Error correctly", () => {
		const error = new CybersourceError("Test error");

		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(CybersourceError);
	});
});