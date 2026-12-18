import { ENDPOINT } from './constants';
import { parseServerResponse } from './serverResponse';
import type { ServerResponse } from './serverResponse';

/**
 * Maximum time allowed for a Medium article request, including reading its body.
 *
 * The endpoint is hosted on Render, where an idle instance may need time to
 * start. Keep this value centralized so it can be tuned if real response-time
 * measurements indicate that a shorter or longer timeout is appropriate.
 */
export const REQUEST_TIMEOUT_MS = 60_000;

/**
 * Fetch the Medium RSS data for a username.
 *
 * The function always returns a Promise: invalid input is reported as a
 * rejected Promise rather than an undefined return value.
 */
export async function fetchMediumRSSFeed(
  username: string,
  signal?: AbortSignal
): Promise<ServerResponse> {
  const normalizedUsername = username.trim().replace(/^@/, '');
  if (normalizedUsername.length === 0) {
    throw new Error('Please enter a Medium username.');
  }

  return fetchArticles(normalizedUsername, signal);
}

async function fetchArticles(username: string, signal?: AbortSignal): Promise<ServerResponse> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const controller = new AbortController();
  let timedOut = false;

  // Forward caller cancellation to the controller used by fetch().
  const abortRequest = () => controller.abort();
  signal?.addEventListener('abort', abortRequest, { once: true });

  // The timeout covers both the HTTP request and reading/parsing its body.
  const timeoutId: ReturnType<typeof setTimeout> = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}${encodeURIComponent(username)}`, {
      method: 'GET',
      signal: controller.signal
    });

    if (!response.ok) {
      const status = response.statusText
        ? `${response.status} ${response.statusText}`
        : String(response.status);
      throw new Error(`The server returned an error (${status}). Please try again.`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error: unknown) {
      // Aborts and body-read/network failures should retain their original
      // classification. Only malformed JSON is an invalid server response.
      if (controller.signal.aborted || isAbortError(error)) {
        throw error;
      }

      if (error instanceof SyntaxError) {
        throw new Error('The server returned malformed JSON. Please try again.');
      }

      throw error;
    }

    // Do not let untrusted JSON reach the UI or stores until its shape has
    // been validated and normalized.
    return parseServerResponse(payload);
  } catch (error: unknown) {
    if (timedOut) {
      throw new Error(`The request timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds. Please try again.`);
    }

    if (signal?.aborted || isAbortError(error)) {
      throw createAbortError();
    }

    if (error instanceof TypeError) {
      throw new Error('Unable to connect to the server. Please check your connection and try again.');
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error('An unexpected error occurred while fetching articles. Please try again.');
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', abortRequest);
  }
}

/** Works with DOMException and AbortError objects from other realms. */
function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function createAbortError(): Error {
  const error = new Error('The request was cancelled.');
  error.name = 'AbortError';
  return error;
}
