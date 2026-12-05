/**
 * Resilient API fetch helper with automatic single retry on transient network drops
 * (e.g., "Failed to fetch" during dev server reload or momentary connection hiccup)
 * and safe JSON parsing for non-JSON proxy error responses (502/504).
 */
export interface ApiFetchOptions extends RequestInit {
  /** Number of automatic retries on network-level "Failed to fetch" errors (default: 1) */
  retries?: number;
  /** Timeout in milliseconds (default: 180000 = 3 minutes) */
  timeoutMs?: number;
}

export function isNetworkFetchError(err: unknown): boolean {
  if (!err) return false;
  const msg = String((err as any)?.message || err || "");
  return (
    msg.includes("Failed to fetch") ||
    msg.includes("NetworkError") ||
    msg.includes("Load failed") ||
    msg.includes("network error") ||
    msg.includes("ERR_CONNECTION") ||
    (err as any)?.name === "TypeError"
  );
}

export function formatClientFetchError(err: unknown, fallback: string): string {
  const name = (err as any)?.name;
  const msg = String((err as any)?.message || "");
  if (name === "AbortError") {
    return "Yêu cầu mất quá nhiều thời gian phản hồi (timeout). Vui lòng thử lại hoặc rút gọn nội dung.";
  }
  if (isNetworkFetchError(err)) {
    return "Không thể kết nối tới máy chủ (mạng chập chờn hoặc máy chủ đang khởi động lại). Vui lòng bấm thử lại sau vài giây.";
  }
  return msg || fallback;
}

export async function apiFetchJson<T = any>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<{ res: Response; data: T }> {
  const { retries = 1, timeoutMs = 180000, ...fetchInit } = options;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        ...fetchInit,
        signal: fetchInit.signal || controller.signal,
      });
      clearTimeout(timer);

      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1400 * (attempt + 1)));
        continue;
      }

      const contentType = res.headers.get("content-type") || "";
      let data: any = {};

      if (contentType.includes("application/json")) {
        data = await res.json().catch(() => ({}));
      } else {
        const text = await res.text().catch(() => "");
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          if (!res.ok) {
            data = {
              error:
                res.status === 504 || res.status === 502 || res.status === 503
                  ? `Máy chủ tạm thời không phản hồi (HTTP ${res.status}). Vui lòng thử lại sau vài giây.`
                  : `Lỗi máy chủ (HTTP ${res.status}). Vui lòng thử lại.`,
            };
          }
        }
      }

      return { res, data: data as T };
    } catch (err: unknown) {
      clearTimeout(timer);
      lastError = err;

      // Retry only on transient network errors (not timeouts or manual aborts)
      if (attempt < retries && isNetworkFetchError(err) && (err as any)?.name !== "AbortError") {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
