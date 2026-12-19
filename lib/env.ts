/** Read an env var; placeholder values from .env.example count as unset. */
const PLACEHOLDER = /^(your-|replace-with-)|your-db\.upstash\.io/;

export function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v && !PLACEHOLDER.test(v) ? v : undefined;
}
