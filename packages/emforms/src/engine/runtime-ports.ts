/**
 * Runtime Ports (part of the `ports.ts` contract)
 *
 * Files, email, outbound HTTP, time, secrets, logging and deferred work. Interfaces only.
 */

/** Private file store (R2 binding on Workers, a local folder on Node). */
export interface FileStore {
  /** Driver name for health checks. */
  readonly driver: 'r2' | 'local' | 'media';
  /** Stores bytes under a key. */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Reads bytes, or null. */
  get(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  /** Deletes a key. */
  delete(key: string): Promise<void>;
}

/** One outgoing email. */
export interface MailMessage {
  /** Recipient. */
  to: string;
  /** Subject. */
  subject: string;
  /** Plain text body. */
  text: string;
  /** Escaped HTML body. */
  html?: string;
  /** Reply-To address. */
  replyTo?: string;
}

/** Sends one email through EmDash `ctx.email` (absent without an `email:deliver` provider). */
export interface Mailer {
  /** True when a provider is configured. */
  readonly available: boolean;
  /** Sends one message; throws on provider errors. */
  send(message: MailMessage): Promise<void>;
}

/** Outbound HTTP through `ctx.http` (3 subrequests per call). */
export interface Http {
  /** Fetches an allowed URL. */
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

/** Time source; tests set it. Never call `Date.now()` deep in logic. */
export interface Clock {
  /** Current time in ms. */
  now(): number;
}

/** Secrets for HMAC keys, created lazily in KV (`state:hmacKey`, `state:ipSalt`). */
export interface SecretStore {
  /** Cache scope (one per site); secrets are cached per isolate under it. */
  readonly scope: string;
  /** Reads a value. */
  get(key: string): Promise<string | null>;
  /** Creates the value only when absent; returns true when this call wrote it. */
  createIfAbsent(key: string, value: string): Promise<boolean>;
}

/** Logger; ids only, never answers, emails, IPs or tokens. */
export interface Logger {
  /** Normal event. */
  info(message: string, data?: Record<string, unknown>): void;
  /** Retry, skip or late cron. */
  warn(message: string, data?: Record<string, unknown>): void;
  /** Unexpected failure. */
  error(message: string, data?: Record<string, unknown>): void;
}

/** Hands work to `after()` (waitUntil on workerd). */
export type Defer = (task: () => Promise<void>) => void;
