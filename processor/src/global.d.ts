import "@fastify/request-context";
import type { ContextData, SessionContextData } from "./libs/fastify/context/context";

declare module "@fastify/request-context" {
      interface RequestContextData {
            request: ContextData;
            session?: SessionContextData;
      }
}

declare module "fastify" {
      interface FastifyInstance {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            vite: any;
      }

      export interface FastifyRequest {
            correlationId?: string;
      }
}

declare global {
      namespace NodeJS {
            interface ProcessEnv {
                  CYBERSOURCE_MERCHANT_ID: string;
                  CYBERSOURCE_KEY_ID: string;
                  CYBERSOURCE_SECRET_KEY: string;
                  CYBERSOURCE_ENVIRONMENT?: string;
            }
      }
}

export {};
