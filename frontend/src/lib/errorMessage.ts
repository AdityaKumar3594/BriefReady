/**
 * Pull the most useful error string out of an Axios error (or any thrown value).
 * Handles:
 *   - { error: string }          — our API shape
 *   - { message: string }        — Express default / rate-limiter shape
 *   - plain string body
 *   - network errors (no response)
 */
export function extractErrorMessage(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;

  // Axios error with a response
  if ('response' in err) {
    const { response } = err as { response?: { status?: number; data?: unknown } };
    if (response) {
      const { status, data } = response;

      if (status === 429) return 'Too many requests — please wait a moment and try again.';

      if (data && typeof data === 'object') {
        const d = data as Record<string, unknown>;
        if (typeof d.error === 'string' && d.error) return d.error;
        if (typeof d.message === 'string' && d.message) return d.message;
      }
      if (typeof data === 'string' && data) return data;
    }
  }

  // Network error (no response at all)
  if ('message' in err && typeof (err as { message: unknown }).message === 'string') {
    const msg = (err as { message: string }).message;
    if (msg === 'Network Error') return 'Cannot reach the server — check that the backend is running.';
    return msg;
  }

  return fallback;
}
