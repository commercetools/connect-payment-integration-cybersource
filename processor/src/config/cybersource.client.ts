import crypto from "node:crypto";
import axios, { type AxiosError, type AxiosInstance, type AxiosRequestConfig } from "axios";
import type { ApiResponseDTO, ApiResponseHeadersDTO } from "../dtos/cybersource/cybersource-payment.dto";

export interface CybersourceConfig {
      merchantId: string;
      cybersourceKeyId: string;
      cybersourceSecretKey: string;
      environment: string;
}

interface CybersourceApiError {
      message?: string;
      code?: string;

      [key: string]: unknown;
}

export class CybersourceError extends Error {
      constructor(
            message: string,
            public statusCode?: number,
            public code?: string,
            public details?: unknown,
      ) {
            super(message);
            this.name = "CybersourceError";
      }
}

export class CybersourceClient {
      private client: AxiosInstance;
      private readonly baseURL: string;
      private readonly merchantId: string;
      private readonly cybersourceKeyId: string;
      private readonly cybersourceSecretKey: string;

      constructor(config: CybersourceConfig) {
            const sanitizedConfig = {
                  ...config,
                  cybersourceKeyId: undefined,
                  cybersourceSecretKey: undefined,
            };
            if (process.env.NODE_ENV !== "production") {
                  console.log("config", sanitizedConfig);
            }
            this.merchantId = config.merchantId;
            this.cybersourceKeyId = config.cybersourceKeyId;
            this.cybersourceSecretKey = config.cybersourceSecretKey;

            this.baseURL =
                  config.environment.toLowerCase() === "production"
                        ? "https://api.cybersource.com"
                        : "https://apitest.cybersource.com";

            this.client = axios.create({
                  baseURL: this.baseURL,
                  timeout: 30000,
            });

            this.client.interceptors.request.use(
                  async (config) => {
                        const url = new URL(config.url || "", config.baseURL);
                        const host = url.host;
                        const requestPath = url.pathname + url.search;
                        const httpMethod = config.method?.toUpperCase() || "GET";
                        let jsonString: string | null = null;

                        if (config.data && (httpMethod === "POST" || httpMethod === "PUT")) {
                              try {
                                    jsonString =
                                          typeof config.data === "string" ? config.data : JSON.stringify(config.data);
                              } catch (e) {
                                    return Promise.reject(
                                          new CybersourceError(
                                                "Failed to stringify request body",
                                                undefined,
                                                undefined,
                                                e,
                                          ),
                                    );
                              }
                        }

                        const generatedHeaders = this.createHeaders(
                              host,
                              httpMethod,
                              requestPath,
                              jsonString,
                              this.cybersourceKeyId,
                              this.cybersourceSecretKey,
                        );

                        config.headers = config.headers || {};

                        Object.assign(config.headers, generatedHeaders);

                        if (jsonString !== null) {
                              config.data = jsonString;
                        } else if (httpMethod !== "POST" && httpMethod !== "PUT") {
                              if (config.headers["Content-Type"] === "application/json") {
                                    config.headers["Content-Type"] = undefined;
                              }
                        }

                        return config;
                  },
                  (error) => {
                        return Promise.reject(
                              new CybersourceError("Request configuration error", undefined, undefined, error),
                        );
                  },
            );
            this.client.interceptors.response.use(
                  (response) => response,
                  (error: AxiosError<CybersourceApiError>) => {
                        if (error.response) {
                              return Promise.reject(
                                    new CybersourceError(
                                          error.response.data?.message || "Cybersource API error",
                                          error.response.status,
                                          error.response.data?.code,
                                          error.response.data,
                                    ),
                              );
                        }
                        if (error.request) {
                              return Promise.reject(new CybersourceError("No response received from Cybersource API"));
                        }
                        return Promise.reject(
                              new CybersourceError("Error setting up request", undefined, undefined, error),
                        );
                  },
            );
      }

      public async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
            try {
                  const response = await this.client.get<T>(url, config);
                  return this.createApiResponse(response.status, response.headers, "Success", response.data);
            } catch (error) {
                  throw this.handleError(error);
            }
      }

      public async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
            try {
                  const response = await this.client.post<T>(url, data, config);
                  return this.createApiResponse(response.status, response.headers, "Success", response.data);
            } catch (error) {
                  throw this.handleError(error);
            }
      }

      public async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
            try {
                  const response = await this.client.put<T>(url, data, config);
                  return this.createApiResponse(response.status, response.headers, "Success", response.data);
            } catch (error) {
                  throw this.handleError(error);
            }
      }

      public async delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
            try {
                  const response = await this.client.delete<T>(url, config);
                  return this.createApiResponse(response.status, response.headers, "Success", response.data);
            } catch (error) {
                  throw this.handleError(error);
            }
      }

      private createHeaders(
            host: string,
            httpMethod: string,
            requestPath: string,
            jsonString: string | null,
            keyId: string,
            secretKey: string,
      ): Record<string, string> {
            const date = new Date().toUTCString();
            const headersList = ["host", "date", "(request-target)", "v-c-merchant-id"];
            let digest: string | null = null;

            if (jsonString && ["POST", "PUT"].includes(httpMethod.toUpperCase())) {
                  digest = `SHA-256=${crypto.createHash("sha256").update(jsonString).digest("base64")}`;
                  headersList.splice(3, 0, "digest");
            }

            const signatureString = headersList
                  .map((header) => {
                        switch (header) {
                              case "host":
                                    return `host: ${host}`;
                              case "date":
                                    return `date: ${date}`;
                              case "(request-target)":
                                    return `(request-target): ${httpMethod.toLowerCase()} ${requestPath}`;
                              case "digest":
                                    return `digest: ${digest}`;
                              case "v-c-merchant-id":
                                    return `v-c-merchant-id: ${this.merchantId}`;
                        }
                        return "";
                  })
                  .join("\n");

            const hmac = crypto.createHmac("sha256", Buffer.from(secretKey, "base64"));
            hmac.update(signatureString);
            const signature = hmac.digest("base64");

            const headers: Record<string, string> = {
                  "v-c-merchant-id": this.merchantId,
                  Date: date,
                  Host: host,
                  Signature: `keyid="${keyId}", algorithm="HmacSHA256", headers="${headersList.join(
                        " ",
                  )}", signature="${signature}"`,
            };

            if (digest) {
                  headers.Digest = digest;
            }

            if (jsonString) {
                  headers["Content-Type"] = "application/json";
            }

            return headers;
      }

      private convertAxiosHeadersToApiHeaders(headers: Record<string, unknown>): ApiResponseHeadersDTO {
            const apiHeaders: ApiResponseHeadersDTO = {};
            for (const [key, value] of Object.entries(headers)) {
                  apiHeaders[key] = Array.isArray(value) ? value : [value as string];
            }
            return apiHeaders;
      }

      private createApiResponse<T>(
            status: number,
            headers: Record<string, unknown>,
            message: string,
            data: T,
      ): ApiResponseDTO<T> {
            return {
                  statusCode: status,
                  headers: this.convertAxiosHeadersToApiHeaders(headers),
                  message,
                  data,
            };
      }

      private handleError(error: unknown): CybersourceError {
            console.log("handleError", JSON.stringify(error, null, 2));

            if (error instanceof CybersourceError) {
                  return error;
            }

            if (axios.isAxiosError(error)) {
                  const axiosError = error as AxiosError<CybersourceApiError>;
                  return new CybersourceError(
                        axiosError.response?.data?.message || "Cybersource API error",
                        axiosError.response?.status,
                        axiosError.response?.data?.code,
                        axiosError.response?.data,
                  );
            }

            return new CybersourceError("An unexpected error occurred", undefined, undefined, error);
      }
}
