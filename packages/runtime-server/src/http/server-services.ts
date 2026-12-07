import { Layer } from "effect";
import { HttpMiddleware } from "effect/http";

import { statelessCapabilitiesLayer } from "#execution";

import { serverErrorReporterLayer } from "./error-reporter.ts";

/** Open CORS without credentials, for clients outside the trusted origins: MCP clients and OAuth discovery. */
export const externalCors = HttpMiddleware.cors({
  allowedOrigins: ["*"],
  allowedMethods: ["GET", "HEAD", "POST", "OPTIONS"],
  exposedHeaders: ["WWW-Authenticate"],
  credentials: false,
});

export const runtimeServicesLayer = Layer.succeed(
  HttpMiddleware.TracerDisabledWhen,
  (request) => request.method === "OPTIONS"
);

export const applicationServicesLayer = Layer.mergeAll(
  serverErrorReporterLayer,
  statelessCapabilitiesLayer
);
