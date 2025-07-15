import type { FastifyInstance } from "fastify";

/**
 * Mock authentication hooks for testing
 */
export const mockAuthHooks = {
  sessionHeaderAuthHook: {
    authenticate: () => async (request: any, reply: any) => {
      // Mock successful session authentication
      request.sessionData = {
        sessionId: request.headers["x-session-id"] || "test-session-id",
        valid: true
      };
    }
  },
  
  jwtAuthHook: {
    authenticate: () => async (request: any, reply: any) => {
      // Mock successful JWT authentication
      request.user = {
        sub: "test-user",
        iat: Date.now(),
        exp: Date.now() + 3600000
      };
    }
  },
  
  oauth2AuthHook: {
    authenticate: () => async (request: any, reply: any) => {
      // Mock successful OAuth2 authentication
      request.user = {
        sub: "test-user",
        scope: "manage_project manage_checkout_payment_intents"
      };
    }
  },
  
  authorizationHook: {
    authorize: (...scopes: string[]) => async (request: any, reply: any) => {
      // Mock successful authorization
      request.authorized = true;
      request.scopes = scopes;
    }
  }
};

/**
 * Mock payment service for testing
 */
export const mockPaymentService = {
  config: async () => {
    return {
      clientKey: "test-client-key",
      environment: "test",
      merchantId: "test-merchant",
      allowedPaymentMethods: ["card", "googlepay", "applepay"]
    };
  },
  
  status: async () => {
    return {
      status: "UP",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      checks: [
        {
          name: "database",
          status: "UP"
        },
        {
          name: "cybersource",
          status: "UP"
        }
      ]
    };
  },
  
  getSupportedPaymentComponents: async () => {
    return {
      dropins: [
        {
          type: "embedded"
        }
      ],
      components: [
        {
          type: "card"
        },
        {
          type: "googlepay"
        }
      ]
    };
  },
  
  modifyPayment: async (options: any) => {
    return {
      outcome: "received"
    };
  }
};