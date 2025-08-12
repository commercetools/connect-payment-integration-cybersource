import { describe, it, expect, beforeEach, vi } from "vitest";
import type { FastifyRequest, FastifyReply, FastifyError } from "fastify";
import type { FastifySchemaValidationError } from "fastify/types/schema";
import { errorHandler } from "../../../../src/libs/fastify/error-handler";
import {
	ErrorAuthErrorResponse,
	ErrorGeneral,
	ErrorRequiredField,
	Errorx,
	MultiErrorx,
} from "@commercetools/connect-payments-sdk";
import { log } from "../../../../src/libs/logger";

// Mock dependencies
vi.mock("../../../../src/libs/logger");


describe("Error Handler", () => {
	let mockRequest: FastifyRequest;
	let mockReply: FastifyReply;
	let mockLog: typeof log;

	beforeEach(() => {
		vi.clearAllMocks();

		// Mock FastifyRequest
		mockRequest = {
			body: {},
		} as FastifyRequest;

		// Mock FastifyReply
		mockReply = {
			status: vi.fn().mockReturnThis(),
			code: vi.fn().mockReturnThis(),
			send: vi.fn().mockReturnThis(),
		} as unknown as FastifyReply;

		// Mock Logger
		mockLog = {
			warn: vi.fn(),
			error: vi.fn(),
			debug: vi.fn(),
		} as any;
		vi.mocked(log).warn = mockLog.warn;
		vi.mocked(log).error = mockLog.error;
		vi.mocked(log).debug = mockLog.debug;
	});

	describe("errorHandler", () => {
		it("should handle Fastify validation errors", () => {
			const error = {
				validation: [
					{
						keyword: "required",
						params: { missingProperty: "testField" },
						instancePath: "/test",
					} as FastifySchemaValidationError,
				],
			} as unknown as FastifyError;

			errorHandler(error as Error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(400);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "A value is required for field testField.",
				statusCode: 400,
				error: "RequiredField",
				errors: [
					{
						code: "RequiredField",
						message: "A value is required for field testField.",
						field: "testField",
					},
				],
			});
		});

		it("should handle ErrorAuthErrorResponse", () => {
			const error = new ErrorAuthErrorResponse("Unauthorized");

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(401);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Unauthorized",
				statusCode: 401,
				errors: [
					{
						code: "invalid_token",
						message: "Unauthorized",
					},
				],
				error: "invalid_token",
				error_description: "Unauthorized",
			});
		});

		it("should handle Errorx instances", () => {
			const error = new ErrorGeneral("Test error");

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(500);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Test error",
				statusCode: 500,
				error: "General",
				errors: [
					{
						code: "General",
						message: "Test error",
					},
				],
			});
		});

		it("should handle MultiErrorx instances", () => {
			const errors = [
				new ErrorRequiredField("field1"),
				new ErrorRequiredField("field2"),
			];
			const error = new MultiErrorx(errors);

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(400);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "A value is required for field field1.",
				statusCode: 400,
				error: "RequiredField",
				errors: [
					{
						code: "RequiredField",
						message: "A value is required for field field1.",
						field: "field1",
					},
					{
						code: "RequiredField",
						message: "A value is required for field field2.",
						field: "field2",
					},
				],
			});
		});

		it("should handle generic Error instances with fallback to ErrorGeneral", () => {
			const error = new Error("Generic error");

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(500);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Internal server error.",
				statusCode: 500,
				error: "General",
				errors: [
					{
						code: "General",
						message: "Internal server error.",
					},
				],
			});
		});

		it("should handle validation errors with enum keyword", () => {
			mockRequest.body = { testField: "invalid" };
			const error = {
				validation: [
					{
						keyword: "enum",
						params: { allowedValues: ["valid1", "valid2"] },
						instancePath: "/testField",
					} as FastifySchemaValidationError,
				],
			} as unknown as FastifyError;

			errorHandler(error as Error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(400);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "The value invalid is not valid for field testField.",
				statusCode: 400,
				error: "InvalidField",
				errors: [
					{
						code: "InvalidField",
						message: "The value invalid is not valid for field testField.",
						field: "testField",
						invalidValue: "invalid",
						allowedValues: ["valid1", "valid2"],
					},
				],
			});
		});

		it("should handle validation errors with custom cancelPayment reason message", () => {
			mockRequest.body = {
				actions: [{ action: "cancelPayment" }],
			};
			const error = {
				validation: [
					{
						keyword: "required",
						params: { missingProperty: "reason" },
						instancePath: "/actions/0",
					} as FastifySchemaValidationError,
				],
			} as unknown as FastifyError;

			errorHandler(error as Error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(400);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Reason for cancellation is required",
				statusCode: 400,
				error: "RequiredField",
				errors: [
					{
						code: "RequiredField",
						message: "Reason for cancellation is required",
						field: "reason",
					},
				],
			});
		});

		it("should handle validation errors that cannot be mapped", () => {
			const error = {
				validation: [
					{
						keyword: "unknown",
						params: {},
						instancePath: "",
					} as FastifySchemaValidationError,
				],
			} as unknown as FastifyError;

			errorHandler(error as Error, mockRequest, mockReply);

			expect(mockReply.code).toHaveBeenCalledWith(400);
			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Request body does not contain valid JSON.",
				statusCode: 400,
				error: "InvalidJsonInput",
				errors: [
					{
						code: "InvalidJsonInput",
						message: "Request body does not contain valid JSON.",
					},
				],
			});
		});

		it("should log errors based on skipLog property", () => {
			const errorWithSkipLog = new Errorx({
				code: "TestError",
				httpErrorStatus: 400,
				message: "Test error with skip log",
				skipLog: true,
			});

			errorHandler(errorWithSkipLog, mockRequest, mockReply);

			expect(mockLog.debug).toHaveBeenCalledWith(
				"Test error with skip log",
				errorWithSkipLog
			);
			expect(mockLog.error).not.toHaveBeenCalled();
		});

		it("should include additional fields in error response", () => {
			const errorWithFields = new Errorx({
				code: "TestError",
				httpErrorStatus: 400,
				message: "Test error with fields",
				fields: {
					customField: "customValue",
					anotherField: 123,
				},
			});

			errorHandler(errorWithFields, mockRequest, mockReply);

			expect(mockReply.send).toHaveBeenCalledWith({
				message: "Test error with fields",
				statusCode: 400,
				error: "TestError",
				errors: [
					{
						code: "TestError",
						message: "Test error with fields",
						customField: "customValue",
						anotherField: 123,
					},
				],
			});
		});
	});
});