export const ROOT_ENV_FILE: string;
export const DEFAULT_DATABASE_URL: string;
export function resolveDatabaseUrl(options?: {
  env?: Record<string, string | undefined>;
  envFile?: string | null;
}): string;
