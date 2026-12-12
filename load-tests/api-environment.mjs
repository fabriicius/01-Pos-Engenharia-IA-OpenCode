/* eslint turbo/no-undeclared-env-vars: "off" -- Standalone uncached local operator workflow. */

/**
 * Environment for the isolated API started by the load runner. The benchmark
 * exercises the emailed confirmation journey, so it pins
 * ACCOUNT_CONFIRMATION_REQUIRED=true whatever the parent shell or `.env` says
 * (ADR 0011).
 */
export function isolatedApiEnvironment({
  parentEnv,
  metricsPort,
  databaseUrl,
  jwtSecret,
}) {
  return {
    ...parentEnv,
    PORT: "3001",
    HOST: "127.0.0.1",
    METRICS_PORT: String(metricsPort),
    METRICS_HOST: "0.0.0.0",
    NODE_ENV: "load-test",
    OTEL_SERVICE_INSTANCE_ID: "k6-api",
    OBSERVABILITY_ENABLED: "true",
    OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:4318",
    DATABASE_URL: databaseUrl,
    EMAIL_PROVIDER: "mailtrap",
    MAILTRAP_HOST: "127.0.0.1",
    MAILTRAP_PORT: "1025",
    MAILTRAP_USER: "local-load",
    MAILTRAP_PASSWORD: "local-load",
    MAILTRAP_FROM: "no-reply@example.invalid",
    JWT_SECRET: jwtSecret,
    APP_URL: "http://127.0.0.1:5173",
    ACCOUNT_CONFIRMATION_REQUIRED: "true",
  };
}
