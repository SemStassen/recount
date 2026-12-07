import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  createdAtColumn,
  metadataColumns,
  primaryIdColumn,
} from "../snippets.ts";
import { sessionsTable, usersTable } from "./identity.ts";

export const jwksTable = pgTable("jwks", {
  ...primaryIdColumn(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  ...createdAtColumn(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    precision: 0,
  }),
  algorithm: text("algorithm"),
  curve: text("curve"),
});

export const oauthClientsTable = pgTable(
  "oauth_clients",
  {
    ...primaryIdColumn(),
    clientId: text("client_id").notNull().unique("oauth_clients_client_id_key"),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    isDisabled: boolean("is_disabled").default(false),
    skipConsent: boolean("skip_consent"),
    enableEndSession: boolean("enable_end_session"),
    subjectType: text("subject_type"),
    scopes: jsonb("scopes").$type<Array<string>>(),
    clientCredentialsScopes: jsonb("client_credentials_scopes")
      .$type<Array<string>>()
      .default([]),
    userId: uuid("user_id").references(() => usersTable.id, {
      name: "oauth_clients_user_id_fkey",
      onDelete: "cascade",
    }),
    name: text("name"),
    clientUri: text("client_uri"),
    iconUri: text("icon_uri"),
    contacts: jsonb("contacts").$type<Array<string>>(),
    tosUri: text("tos_uri"),
    policyUri: text("policy_uri"),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: jsonb("redirect_uris").$type<Array<string>>().notNull(),
    postLogoutRedirectUris: jsonb("post_logout_redirect_uris").$type<
      Array<string>
    >(),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: boolean(
      "backchannel_logout_session_required"
    ),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text("jwks"),
    jwksUri: text("jwks_uri"),
    grantTypes: jsonb("grant_types").$type<Array<string>>(),
    responseTypes: jsonb("response_types").$type<Array<string>>(),
    requirePkce: boolean("require_pkce"),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
    referenceId: text("reference_id"),
    metadata: jsonb("metadata"),
    ...metadataColumns(),
  },
  (table) => [index("oauth_clients_user_id_idx").on(table.userId)]
);

export const oauthResourcesTable = pgTable("oauth_resources", {
  ...primaryIdColumn(),
  identifier: text("identifier")
    .notNull()
    .unique("oauth_resources_identifier_key"),
  name: text("name").notNull(),
  accessTokenTtlSeconds: integer("access_token_ttl_seconds"),
  refreshTokenTtlSeconds: integer("refresh_token_ttl_seconds"),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: jsonb("allowed_scopes").$type<Array<string>>(),
  customClaims: jsonb("custom_claims"),
  dpopBoundAccessTokensRequired: boolean(
    "dpop_bound_access_tokens_required"
  ).default(false),
  isDisabled: boolean("is_disabled").default(false),
  policyVersion: integer("policy_version").default(1),
  metadata: jsonb("metadata"),
  ...metadataColumns(),
});

export const oauthClientResourcesTable = pgTable(
  "oauth_client_resources",
  {
    ...primaryIdColumn(),
    clientId: text("client_id")
      .references(() => oauthClientsTable.clientId, {
        name: "oauth_client_resources_client_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    resourceId: text("resource_id")
      .references(() => oauthResourcesTable.identifier, {
        name: "oauth_client_resources_resource_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    metadata: jsonb("metadata"),
    ...createdAtColumn(),
  },
  (table) => [
    uniqueIndex("oauth_client_resources_client_id_resource_id_key").on(
      table.clientId,
      table.resourceId
    ),
    index("oauth_client_resources_resource_id_idx").on(table.resourceId),
  ]
);

export const oauthRefreshTokensTable = pgTable(
  "oauth_refresh_tokens",
  {
    ...primaryIdColumn(),
    token: text("token").notNull().unique("oauth_refresh_tokens_token_key"),
    clientId: text("client_id")
      .references(() => oauthClientsTable.clientId, {
        name: "oauth_refresh_tokens_client_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    sessionId: uuid("session_id").references(() => sessionsTable.id, {
      name: "oauth_refresh_tokens_session_id_fkey",
      onDelete: "set null",
    }),
    userId: uuid("user_id")
      .references(() => usersTable.id, {
        name: "oauth_refresh_tokens_user_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: jsonb("resources").$type<Array<string>>(),
    requestedUserInfoClaims: jsonb("requested_user_info_claims").$type<
      Array<string>
    >(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      precision: 0,
    }),
    ...createdAtColumn(),
    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
      precision: 0,
    }),
    rotatedAt: timestamp("rotated_at", {
      withTimezone: true,
      precision: 0,
    }),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at", {
      withTimezone: true,
      precision: 0,
    }),
    authenticatedAt: timestamp("authenticated_at", {
      withTimezone: true,
      precision: 0,
    }),
    confirmation: jsonb("confirmation"),
    scopes: jsonb("scopes").$type<Array<string>>().notNull(),
  },
  (table) => [
    index("oauth_refresh_tokens_client_id_idx").on(table.clientId),
    index("oauth_refresh_tokens_session_id_idx").on(table.sessionId),
    index("oauth_refresh_tokens_user_id_idx").on(table.userId),
    index("oauth_refresh_tokens_authorization_code_id_idx").on(
      table.authorizationCodeId
    ),
  ]
);

export const oauthAccessTokensTable = pgTable(
  "oauth_access_tokens",
  {
    ...primaryIdColumn(),
    token: text("token").unique("oauth_access_tokens_token_key"),
    clientId: text("client_id")
      .references(() => oauthClientsTable.clientId, {
        name: "oauth_access_tokens_client_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    sessionId: uuid("session_id").references(() => sessionsTable.id, {
      name: "oauth_access_tokens_session_id_fkey",
      onDelete: "set null",
    }),
    userId: uuid("user_id").references(() => usersTable.id, {
      name: "oauth_access_tokens_user_id_fkey",
      onDelete: "cascade",
    }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: jsonb("resources").$type<Array<string>>(),
    requestedUserInfoClaims: jsonb("requested_user_info_claims").$type<
      Array<string>
    >(),
    refreshTokenId: uuid("refresh_token_id").references(
      () => oauthRefreshTokensTable.id,
      {
        name: "oauth_access_tokens_refresh_token_id_fkey",
        onDelete: "cascade",
      }
    ),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      precision: 0,
    }),
    ...createdAtColumn(),
    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
      precision: 0,
    }),
    confirmation: jsonb("confirmation"),
    scopes: jsonb("scopes").$type<Array<string>>().notNull(),
  },
  (table) => [
    index("oauth_access_tokens_client_id_idx").on(table.clientId),
    index("oauth_access_tokens_session_id_idx").on(table.sessionId),
    index("oauth_access_tokens_user_id_idx").on(table.userId),
    index("oauth_access_tokens_authorization_code_id_idx").on(
      table.authorizationCodeId
    ),
    index("oauth_access_tokens_refresh_token_id_idx").on(table.refreshTokenId),
  ]
);

export const oauthConsentsTable = pgTable(
  "oauth_consents",
  {
    ...primaryIdColumn(),
    clientId: text("client_id")
      .references(() => oauthClientsTable.clientId, {
        name: "oauth_consents_client_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    userId: uuid("user_id").references(() => usersTable.id, {
      name: "oauth_consents_user_id_fkey",
      onDelete: "cascade",
    }),
    referenceId: text("reference_id"),
    resources: jsonb("resources").$type<Array<string>>(),
    requestedUserInfoClaims: jsonb("requested_user_info_claims").$type<
      Array<string>
    >(),
    scopes: jsonb("scopes").$type<Array<string>>().notNull(),
    ...metadataColumns(),
  },
  (table) => [
    index("oauth_consents_client_id_idx").on(table.clientId),
    index("oauth_consents_user_id_idx").on(table.userId),
  ]
);

/** Stores deterministic SHA-256 hashes of client-assertion `jti` values for replay protection. */
export const oauthClientAssertionsTable = pgTable("oauth_client_assertions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    precision: 0,
  }).notNull(),
});
