export const config = {
      projectKey: process.env.CTP_PROJECT_KEY || "payment-integration",
      clientId: process.env.CTP_CLIENT_ID || "xxx",
      clientSecret: process.env.CTP_CLIENT_SECRET || "xxx",
      jwksUrl: process.env.CTP_JWKS_URL || "https://mc-api.europe-west1.gcp.commercetools.com/.well-known/jwks.json",
      jwtIssuer: process.env.CTP_JWT_ISSUER || "https://mc-api.europe-west1.gcp.commercetools.com",
      authUrl: process.env.CTP_AUTH_URL || "https://auth.europe-west1.gcp.commercetools.com",
      apiUrl: process.env.CTP_API_URL || "https://api.europe-west1.gcp.commercetools.com",
      sessionUrl: process.env.CTP_SESSION_URL || "https://session.europe-west1.gcp.commercetools.com/",
      healthCheckTimeout: Number.parseInt(process.env.HEALTH_CHECK_TIMEOUT || "5000"),

      loggerLevel: process.env.LOGGER_LEVEL || "info",

      cybersourceSecretKey: process.env.CYBERSOURCE_SECRET_KEY,
      cybersourceKeyId: process.env.CYBERSOURCE_KEY_ID,
      cyberSourceEnvironment: process.env.CYBERSOURCE_ENVIRONMENT,
      cybersourceMerchantId: process.env.CYBERSOURCE_MERCHANT_ID,
      cybersourceTargetOrigin: process.env.CYBERSOURCE_TARGET_ORIGIN,
      allowedCardNetworks: process.env.ALLOWED_CARD_NETWORKS || "VISA,MASTERCARD,AMEX",
      allowedPaymentTypes: process.env.ALLOWED_PAYMENT_TYPES || "PANENTRY,CLICKTOPAY,GOOGLEPAY,APPLEPAY",
};

export const getConfig = () => {
      return config;
};
