import { defineConfig } from "drizzle-kit";
import { resolveDatabaseUrl } from "./scripts/database-config.cjs";

export default defineConfig({
  dialect: "postgresql",
  schema: "./drizzle/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
});
