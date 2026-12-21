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
    /**
     * Таймаут заводится за шлагбаумом, а не перед ним.
     *
     * Секундомер стоял здесь же, но строкой выше `limited()`, и двадцать
     * секунд начинали течь, пока запрос ещё ждал своей очереди. На странице
     * команды, где фетчей десятки, а мест восемь, последние в очереди ждали
     * дольше собственного таймаута: их обрывало -- часть до отправки, часть
     * посреди тела, откуда и бралось `Failed to set fetch cache ...
     * [TypeError: terminated]`. Каждый обрыв уходил в retry, retry вставал в
     * конец той же очереди, очередь росла -- и второй заход на страницу
     * выходил медленнее первого, а кэш Next не прогревался никогда.
     *
     * Теперь отсчёт начинается, когда запрос действительно уходит, и
     * двадцать секунд снова означают «двадцать секунд на ответ».
     */
    let timer: ReturnType<typeof setTimeout> | undefined;
    let release: (() => void) | undefined;

    try {
      const answer = await limited(async () => {
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), timeoutMs);

        if (options.signal) {
          const stop = () => controller.abort();
          options.signal.addEventListener('abort', stop, { once: true });
          // Слушатель снимается вместе с попыткой: при трёх попытках и общем
          // сигнале на вызов они иначе копятся на нём до конца запроса.
          release = () => options.signal?.removeEventListener('abort', stop);
        }

        const response = await fetch(url, {
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...headers },
          signal: controller.signal,
          next: revalidate > 0 ? { revalidate } : undefined,
          cache: revalidate > 0 ? undefined : 'no-store',
        } as RequestInit);

        const { ok, status, statusText } = response;
        if (status === 404 && nullOn404) return { ok, status, statusText, text: null };

        /**
         * Тело читается под тем же шлагбаумом, что и сам запрос.
         *
         * Место в очереди освобождалось по приходу заголовков, а сокет после
         * этого ещё качал свои девяносто килобайт -- уже снаружи барьера. На
         * странице команды, где запросов сотни, «восемь одновременных» на
         * деле означало десятки открытых соединений к одному хосту: Node
         * упирался в них и отвечал ENOTFOUND и десятисекундными таймаутами
         * на подключение там, где curl с той же машины соединяется за треть
         * секунды. Теперь место занято до последнего байта, и восемь значит
         * восемь.
         */
        const text = await response.text().catch(() => (ok ? null : ''));
        return { ok, status, statusText, text };
      });

      if (answer.status === 404 && nullOn404) return null;

      if (!answer.ok) {
        const retryable = answer.status >= 500 || answer.status === 429;
        if (retryable && attempt < retries) {
          await sleep(250 * 2 ** attempt);
          continue;
        }
        const body = answer.text ?? '';
        throw new ProviderError(
          `${answer.status} ${answer.statusText}${body ? ` -- ${body.slice(0, 180)}` : ''}`,
          answer.status,
          url,
        );
      }

      const text = answer.text;
      if (!text) return null;
      // A provider behind a CDN challenge answers 200 with an HTML page; that is
      // not data, and parsing it as JSON would throw a useless SyntaxError.
      if (text.trimStart().startsWith('<')) {
        throw new ProviderError('provider returned HTML instead of JSON', answer.status, url);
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
      if (timer) clearTimeout(timer);
      release?.();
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
