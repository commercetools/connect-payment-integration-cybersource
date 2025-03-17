import axios, { AxiosInstance, AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import {
    ApiResponseDTO,
    ApiResponseHeadersDTO
} from '../dtos/cybersource-payment.dto';

export interface CybersourceConfig {
    merchantId: string;
    sharedSecret: string;
    environment: string;
}

interface CybersourceApiError {
    message?: string;
    code?: string;
    [key: string]: any;
}

export class CybersourceError extends Error {
    constructor(
        message: string,
        public statusCode?: number,
        public code?: string,
        public details?: any
    ) {
        super(message);
        this.name = 'CybersourceError';
    }
}

export class CybersourceClient {
    private client: AxiosInstance;
    private readonly baseURL: string;
    private readonly merchantId: string;
    private readonly sharedSecret: string;

    constructor(config: CybersourceConfig) {
        this.merchantId = config.merchantId;
        this.sharedSecret = config.sharedSecret;

        this.baseURL = config.environment === 'production'
            ? 'https://api.cybersource.com/v2'
            : 'https://apitest.cybersource.com/v2';

        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: 30000,
            headers: {
                'Content-Type': 'application/json',
            },
        });

        this.client.interceptors.request.use(
            (config) => {
                const timestamp = new Date().toISOString();
                const signature = this.generateSignature(timestamp, config.method || 'GET', config.url || '');

                config.headers['v-c-merchant-id'] = this.merchantId;
                config.headers['v-c-date'] = timestamp;
                config.headers['v-c-signature'] = signature;

                return config;
            },
            (error) => {
                return Promise.reject(new CybersourceError('Request configuration error', undefined, undefined, error));
            }
        );

        // Add response interceptor for error handling
        this.client.interceptors.response.use(
            (response) => response,
            (error: AxiosError<CybersourceApiError>) => {
                if (error.response) {
                    return Promise.reject(
                        new CybersourceError(
                            error.response.data?.message || 'Cybersource API error',
                            error.response.status,
                            error.response.data?.code,
                            error.response.data
                        )
                    );
                } else if (error.request) {
                    return Promise.reject(
                        new CybersourceError('No response received from Cybersource API')
                    );
                } else {
                    return Promise.reject(
                        new CybersourceError('Error setting up request', undefined, undefined, error)
                    );
                }
            }
        );
    }

    private generateSignature(timestamp: string, method: string, path: string): string {
        const dataToSign = `${timestamp}${method}${path}`;
        const crypto = require('crypto');
        const hmac = crypto.createHmac('sha256', this.sharedSecret);
        hmac.update(dataToSign);
        return hmac.digest('base64');
    }

    private convertAxiosHeadersToApiHeaders(headers: any): ApiResponseHeadersDTO {
        const apiHeaders: ApiResponseHeadersDTO = {};
        Object.entries(headers).forEach(([key, value]) => {
            apiHeaders[key] = Array.isArray(value) ? value : [value as string];
        });
        return apiHeaders;
    }

    private createApiResponse<T>(
        status: number,
        headers: any,
        message: string,
        data: T
    ): ApiResponseDTO<T> {
        return {
            statusCode: status,
            headers: this.convertAxiosHeadersToApiHeaders(headers),
            message,
            data
        };
    }

    public async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
        try {
            const response = await this.client.get<T>(url, config);
            return this.createApiResponse(
                response.status,
                response.headers,
                'Success',
                response.data
            );
        } catch (error) {
            throw this.handleError(error);
        }
    }

    public async post<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
        try {
            const response = await this.client.post<T>(url, data, config);
            return this.createApiResponse(
                response.status,
                response.headers,
                'Success',
                response.data
            );
        } catch (error) {
            throw this.handleError(error);
        }
    }

    public async put<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
        try {
            const response = await this.client.put<T>(url, data, config);
            return this.createApiResponse(
                response.status,
                response.headers,
                'Success',
                response.data
            );
        } catch (error) {
            throw this.handleError(error);
        }
    }

    public async delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseDTO<T>> {
        try {
            const response = await this.client.delete<T>(url, config);
            return this.createApiResponse(
                response.status,
                response.headers,
                'Success',
                response.data
            );
        } catch (error) {
            throw this.handleError(error);
        }
    }

    private handleError(error: any): CybersourceError {
        if (error instanceof CybersourceError) {
            return error;
        }

        if (axios.isAxiosError(error)) {
            const axiosError = error as AxiosError<CybersourceApiError>;
            return new CybersourceError(
                axiosError.response?.data?.message || 'Cybersource API error',
                axiosError.response?.status,
                axiosError.response?.data?.code,
                axiosError.response?.data
            );
        }

        return new CybersourceError(
            'An unexpected error occurred',
            undefined,
            undefined,
            error
        );
    }
}

// Create a singleton instance with config from environment
export const cybersourceClient = new CybersourceClient({
    merchantId: process.env.CYBERSOURCE_MERCHANT_ID || '',
    sharedSecret: process.env.CYBERSOURCE_SHARED_SECRET || '',
    environment: process.env.CYBERSOURCE_ENVIRONMENT || 'test'
});
