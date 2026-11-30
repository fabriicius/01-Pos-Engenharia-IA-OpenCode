/* global __dirname */
const { readFileSync } = require("node:fs");
const process = require("node:process");
const { URL } = require("node:url");
const { resolve } = require("node:path");
const { parseEnv } = require("node:util");

const ROOT_ENV_FILE = resolve(__dirname, "../.env");
const DEFAULT_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

function resolveDatabaseUrl({
  env = process.env,
  envFile = ROOT_ENV_FILE,
} = {}) {
  let value = env.DATABASE_URL;
  if (value === undefined && envFile) {
    try {
      value = parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL;
    } catch (error) {
      if (error.code !== "ENOENT")
        // eslint-disable-next-line preserve-caught-error -- Keep private file contents/paths out of diagnostics.
        throw new Error(
          "Unable to read the database development configuration",
        );
    }
  }
  value ??= DEFAULT_DATABASE_URL;
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname)
      throw new Error();
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL");
  }
  return value;
}

exports.ROOT_ENV_FILE = ROOT_ENV_FILE;
exports.DEFAULT_DATABASE_URL = DEFAULT_DATABASE_URL;
exports.resolveDatabaseUrl = resolveDatabaseUrl;
