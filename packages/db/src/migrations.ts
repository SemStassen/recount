/** Every migrator shares this table, or each would re-apply migrations the others recorded. */
export const migrationsTable = "__drizzle_migrations__";
