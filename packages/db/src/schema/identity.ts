import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  smallint,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";
import { workspacesTable } from "./workspace.ts";

export const usersTable = pgTable(
  "users",
  {
    ...primaryIdColumn(),
    // Columns
    fullName: varchar("full_name").notNull(),
    email: varchar("email").notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    /** @deprecated Moved to `workspace_member`. Kept for Better Auth compatibility.  */
    imageUrl: varchar("image_url"),
    // Weekday the user's calendar weeks start on: 0 is Sunday, 1 is Monday.
    weekStartsOn: smallint("week_starts_on").notNull().default(1),
    ...metadataColumns(),
  },
  (table) => [
    check(
      "users_week_starts_on_check",
      sql`${table.weekStartsOn} between 0 and 6`
    ),
  ]
);

export const sessionsTable = pgTable("sessions", {
  ...primaryIdColumn(),
  // References
  userId: uuid("user_id")
    .references(() => usersTable.id, {
      name: "sessions_user_id_fkey",
      onDelete: "cascade",
    })
    .notNull(),
  // Columns
  sessionToken: varchar("session_token").notNull(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    precision: 0,
  }).notNull(),
  ipAddress: varchar("ip_address").notNull(),
  userAgent: varchar("user_agent").notNull(),
  lastActiveWorkspaceId: uuid("last_active_workspace_id").references(
    () => workspacesTable.id,
    {
      name: "sessions_last_active_workspace_id_fkey",
      onDelete: "set null",
    }
  ),
  ...metadataColumns(),
});

export const accountsTable = pgTable("accounts", {
  ...primaryIdColumn(),
  // References
  userId: uuid("user_id")
    .references(() => usersTable.id, {
      name: "accounts_user_id_fkey",
      onDelete: "cascade",
    })
    .notNull(),
  // Columns
  accountId: varchar("account_id").notNull(),
  providerId: varchar("provider_id").notNull(),
  accessToken: varchar("access_token"),
  refreshToken: varchar("refresh_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
    precision: 0,
  }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    withTimezone: true,
    precision: 0,
  }),
  scope: varchar("scope"),
  idToken: varchar("id_token"),
  password: varchar("password"),
  ...metadataColumns(),
});

export const verificationsTable = pgTable("verifications", {
  ...primaryIdColumn(),
  // Columns
  identifier: varchar("identifier").notNull(),
  value: varchar("value").notNull(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    precision: 0,
  }).notNull(),
  // Metadata
  ...metadataColumns(),
});
