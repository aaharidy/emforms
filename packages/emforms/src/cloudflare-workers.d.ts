// Types for the Workers-only module used by plugin-cf.
declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>;
}
