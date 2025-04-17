import { CardBuilder } from "../components/payment-methods/card/card";
import { InvoiceBuilder } from "../components/payment-methods/invoice/invoice";
import { PurchaseOrderBuilder } from "../components/payment-methods/purchase-order/purchase-order";
import { CybersourcePaymentSDK } from "../cybersource-payment-s-d-k.ts";

import {
    DropinType,
    EnablerOptions,
    PaymentComponentBuilder,
    PaymentDropinBuilder,
    PaymentEnabler,
    PaymentResult,
} from "./payment-enabler";
import { DropinEmbeddedBuilder } from "../dropin/dropin-embedded";

declare global {
    interface ImportMeta {
        env: any;
    }
}

export type BaseOptions = {
    sdk: CybersourcePaymentSDK;
    processorUrl: string;
    sessionId: string;
    environment: string;
    locale?: string;
    authToken?: string;
    onComplete: (result: PaymentResult) => void;
    onError: (error?: any) => void;
};

export class CybersourcePaymentEnabler implements PaymentEnabler {
    setupData: Promise<{
        baseOptions: BaseOptions;
        supportedComponents: Map<string, any>;
        supportedDropins: Map<string, any>;
    }>;

    constructor(options: EnablerOptions) {
        this.setupData = CybersourcePaymentEnabler._Setup(options);
    }

    private static _Setup = async (
        options: EnablerOptions
    ): Promise<{
        baseOptions: BaseOptions;
        supportedComponents: Map<string, any>;
        supportedDropins: Map<string, any>;
    }> => {
        // Fetch SDK config from processor
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
                'X-Session-Id': options.sessionId
            };

            if (options.authToken) {
                headers['Authorization'] = `Bearer ${options.authToken}`;
            }

            const configResponse = await fetch(`${options.processorUrl}/operations/config`, {
                method: 'GET',
                headers
            });

            if (!configResponse.ok) {
                console.error(`Failed to fetch config: ${configResponse.statusText}`);
                throw new Error(`Failed to fetch config: ${configResponse.statusText}`);
            }

            const configJson = await configResponse.json();

            const sdkOptions = {
                environment: configJson.environment || "test",
                authToken: options.authToken
            };

            // Create SDK instance
            const sdk = new CybersourcePaymentSDK(sdkOptions);

            try {
                // Get supported payment components from the processor
                const paymentComponents = await sdk.getSupportedPaymentComponents(
                    options.processorUrl,
                    options.sessionId
                );

                // Map of all potential component types to their builder classes
                const componentBuilders = {
                    // Basic payment methods that we have implementations for
                    card: CardBuilder,
                    invoice: InvoiceBuilder,
                    purchaseorder: PurchaseOrderBuilder,

                    // Map other payment methods to card for now
                    // These would be replaced with proper implementations when available
                    googlepay: CardBuilder,
                    applepay: CardBuilder,
                    visacheckout: CardBuilder,
                    paypal: CardBuilder,
                    banktransfer: CardBuilder,
                    klarna: CardBuilder,
                    ach: CardBuilder,
                    echeck: CardBuilder,
                    eft: CardBuilder,
                    ideal: CardBuilder,
                    sofort: CardBuilder,
                    wechatpay: CardBuilder,
                    alipay: CardBuilder,
                };

                // Map of supported dropin types to their builder classes
                const dropinBuilders = {
                    embedded: DropinEmbeddedBuilder,
                    // hpp: DropinHppBuilder,
                };

                // Create maps of only the supported components and dropins
                const supportedComponents = new Map();
                paymentComponents.components.forEach(component => {
                    if (componentBuilders[component.type]) {
                        supportedComponents.set(component.type, componentBuilders[component.type]);
                    }
                });

                const supportedDropins = new Map();
                paymentComponents.dropins.forEach(dropin => {
                    if (dropinBuilders[dropin.type]) {
                        supportedDropins.set(dropin.type, dropinBuilders[dropin.type]);
                    }
                });

                return {
                    baseOptions: {
                        sdk,
                        processorUrl: options.processorUrl,
                        sessionId: options.sessionId,
                        environment: sdkOptions.environment,
                        authToken: options.authToken,
                        onComplete: options.onComplete || (() => {
                        }),
                        onError: options.onError || (() => {
                        }),
                    },
                    supportedComponents,
                    supportedDropins,
                };
            } catch (error) {
                console.error('Error fetching payment components:', error);
                // If we can't get payment components, return defaults
                return {
                    baseOptions: {
                        sdk,
                        processorUrl: options.processorUrl,
                        sessionId: options.sessionId,
                        environment: sdkOptions.environment,
                        authToken: options.authToken,
                        onComplete: options.onComplete || (() => {
                        }),
                        onError: options.onError || (() => {
                        }),
                    },
                    supportedComponents: new Map([['card', CardBuilder]]),
                    supportedDropins: new Map([['embedded', DropinEmbeddedBuilder]]),
                };
            }
        } catch (error) {
            console.error('Error fetching config:', error);
            // Fallback to default configuration if we can't fetch it
            const sdkOptions = {
                environment: "test",
                authToken: options.authToken
            };

            // Create SDK instance
            const sdk = new CybersourcePaymentSDK(sdkOptions);

            return {
                baseOptions: {
                    sdk,
                    processorUrl: options.processorUrl,
                    sessionId: options.sessionId,
                    environment: sdkOptions.environment,
                    authToken: options.authToken,
                    onComplete: options.onComplete || (() => {
                    }),
                    onError: options.onError || (() => {
                    }),
                },
                supportedComponents: new Map([['card', CardBuilder]]),
                supportedDropins: new Map([['embedded', DropinEmbeddedBuilder]]),
            };
        }
    };

    /**
     * Refresh the setup data
     */
    public async refreshSetup(options: EnablerOptions): Promise<void> {
        console.log('Refreshing payment enabler setup');
        this.setupData = CybersourcePaymentEnabler._Setup(options);
        await this.setupData; // Wait for setup to complete
        console.log('Payment enabler setup refreshed');
    }

    /**
     * Create a payment session
     */
    public async createSession(returnUrl?: string): Promise<{
        sessionData: { id: string; context: string };
        paymentReference: string;
    }> {
        const { baseOptions } = await this.setupData;

        try {
            return await baseOptions.sdk.createSession(
                baseOptions.processorUrl,
                baseOptions.sessionId,
                returnUrl,
                baseOptions.authToken
            );
        } catch (error) {
            console.error('Error creating session:', error);

            // Check if it's a session expiration error
            if (error instanceof Error) {
                if (error.message.includes('Session Expired') ||
                    error.message.includes('Session not active') ||
                    error.message.includes('401') ||
                    error.message.includes('invalid_token')) {

                    // Get the error details if available
                    let errorDetails: any = {};
                    try {
                        if (typeof error === 'object' && error !== null) {
                            errorDetails = error;
                        } else if (typeof (error as any).cause === 'object' && (error as any).cause !== null) {
                            errorDetails = (error as any).cause;
                        }
                    } catch (e) {
                        // Ignore parse errors
                    }

                    // Notify the user that their session has expired
                    baseOptions.onError({
                        type: 'session_expired',
                        message: 'Your session has expired. Please refresh the page and try again.',
                        details: errorDetails
                    });
                }
            }

            throw error;
        }
    }

    async createComponentBuilder(
        type: string
    ): Promise<PaymentComponentBuilder | never> {
        const { baseOptions, supportedComponents } = await this.setupData;

        if (!supportedComponents.has(type)) {
            throw new Error(
                `Component type not supported: ${type}. Supported types: ${Array.from(
                    supportedComponents.keys()
                ).join(", ")}`
            );
        }

        const ComponentBuilderClass = supportedComponents.get(type);
        return new ComponentBuilderClass(baseOptions);
    }

    async createDropinBuilder(
        type: DropinType
    ): Promise<PaymentDropinBuilder | never> {
        const { baseOptions, supportedDropins } = await this.setupData;

        if (!supportedDropins.has(type)) {
            throw new Error(
                `Dropin type not supported: ${type}. Supported types: ${Array.from(
                    supportedDropins.keys()
                ).join(", ")}`
            );
        }

        const DropinBuilderClass = supportedDropins.get(type);
        return new DropinBuilderClass(baseOptions);
    }


}
