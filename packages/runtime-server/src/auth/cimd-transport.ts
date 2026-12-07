import { Effect, Option } from "effect";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

// CIMD asks the authorization server to avoid private and loopback addresses: https://datatracker.ietf.org/doc/html/draft-ietf-oauth-client-id-metadata-document-00#section-6.5
// Standard fetch cannot pin a DNS-resolved IP, so a hostname could rebind between check and connect.
// Accepted on Cloudflare Workers because plain fetch leaves from Cloudflare's public edge (no VPC
// binding or VM metadata endpoint). If deployed inside a private VPC, swap in a DNS-pinning transport.
export const fetchClientMetadataResource = Effect.fn(
  "CimdTransport.fetchClientMetadataResource"
)(function* (webRequest: globalThis.Request) {
  const httpClient = yield* HttpClient.HttpClient;

  const request = HttpClientRequest.get(webRequest.url).pipe(
    HttpClientRequest.setHeaders(webRequest.headers)
  );

  const response = yield* httpClient
    .execute(request)
    .pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" })
    );

  return yield* Option.match(HttpClientResponse.toWeb(response), {
    onNone: () =>
      Effect.die(new Error("Expected FetchHttpClient Web Response")),
    onSome: Effect.succeed,
  });
});
