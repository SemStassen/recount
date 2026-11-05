import { Redacted } from "effect";

export const postgresServer = {
  user: "recount",
  password: "password",
  templateDatabase: "recount_template",
} as const;

/**
 * The role that tests run as. Like the production role, it reads and writes
 * all tables but cannot bypass row-level security.
 */
export const applicationRole = "application";

export const createApplicationRole = [
  `create role ${applicationRole} nologin nobypassrls`,
  `grant pg_read_all_data, pg_write_all_data to ${applicationRole}`,
] as const;

export const postgresUrl = (
  port: number,
  database: string,
  { role }: { readonly role?: string } = {}
) =>
  Redacted.make(
    `postgres://${postgresServer.user}:${postgresServer.password}@127.0.0.1:${port}/${database}${
      role === undefined
        ? ""
        : `?options=${encodeURIComponent(`-c role=${role}`)}`
    }`
  );
