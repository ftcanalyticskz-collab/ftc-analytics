import { USER_AGENT } from './config';
import { limited } from './limit';

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  /** Seconds Next's data cache may serve this response for. 0 disables caching. */
  revalidate?: number;
  timeoutMs?: number;
  retries?: number;
  /** Treat 404 as "no data" and resolve to null instead of throwing. */
  nullOn404?: boolean;
  signal?: AbortSignal;
}

/**
 * A team profile fans out across every season it has competed in, so a cold
 * cache can issue dozens of provider calls at once. 12s was tight enough that
 * the first load of a long-running team could abort and 500.
 */
const DEFAULT_TIMEOUT = 20_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * One JSON fetch with timeout, bounded retries on transient failures, and
 * Next's data cache wired to a per-call revalidate window. Every provider call
 * goes through here so timing and failure handling are uniform.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T | null> {
  const { headers = {}, revalidate = 0, timeoutMs = DEFAULT_TIMEOUT, retries = 2, nullOn404 = true } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    if (options.signal) {
      options.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    try {
      const response = await limited(() =>
        fetch(url, {
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...headers },
          signal: controller.signal,
          next: revalidate > 0 ? { revalidate } : undefined,
          cache: revalidate > 0 ? undefined : 'no-store',
        } as RequestInit),
      );

      if (response.status === 404 && nullOn404) return null;

      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 429;
        if (retryable && attempt < retries) {
          await sleep(250 * 2 ** attempt);
          continue;
        }
        const body = await response.text().catch(() => '');
        throw new ProviderError(
          `${response.status} ${response.statusText}${body ? ` -- ${body.slice(0, 180)}` : ''}`,
          response.status,
          url,
        );
      }

      const text = await response.text();
      if (!text) return null;
      // A provider behind a CDN challenge answers 200 with an HTML page; that is
      // not data, and parsing it as JSON would throw a useless SyntaxError.
      if (text.trimStart().startsWith('<')) {
        throw new ProviderError('provider returned HTML instead of JSON', response.status, url);
      }
      return JSON.parse(text) as T;
    } catch (error) {
      lastError = error;
      if (error instanceof ProviderError) throw error;
      if (attempt < retries) {
        await sleep(250 * 2 ** attempt);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  const message = lastError instanceof Error ? lastError.message : 'unknown transport failure';
  throw new ProviderError(message, 0, url);
}

/** Resolve many provider calls without letting one failure sink the batch. */
export async function settleAll<T>(tasks: Promise<T>[]): Promise<(T | null)[]> {
  const results = await Promise.allSettled(tasks);
  return results.map((result) => (result.status === 'fulfilled' ? result.value : null));
}
