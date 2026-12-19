import type { Article } from './article';
import type { ServerResponse } from './serverResponse';
import type { UserProfile } from './UserProfile';

export type FetchArticles = (
  username: string,
  signal?: AbortSignal
) => Promise<ServerResponse>;

export interface AuthorSearchState {
  clearPreviousSearchState(): void;
  setLoading(isLoading: boolean): void;
  setError(message: string): void;
  setResults(username: string, profile: UserProfile, articles: Article[]): void;
}

export interface AuthorSearchControllerOptions {
  fetchArticles: FetchArticles;
  state: AuthorSearchState;
  createProfile(link: string, image: string): UserProfile;
}

/**
 * Coordinates one author search at a time and owns its request lifecycle.
 * The state and fetch dependencies are injected so the same orchestration
 * used by the Svelte component can be tested without mounting a browser UI.
 */
export function createAuthorSearchController({
  fetchArticles,
  state,
  createProfile
}: AuthorSearchControllerOptions) {
  let activeRequestController: AbortController | undefined;

  async function search(rawUsername: string): Promise<void> {
    const username = rawUsername.trim().replace(/^@/, '');

    // Invalid input must not erase the last successful result. The controller
    // also prevents overlapping searches from competing for shared UI state.
    if (username.length === 0 || activeRequestController !== undefined) {
      return;
    }

    const requestController = new AbortController();
    activeRequestController = requestController;

    state.clearPreviousSearchState();
    state.setLoading(true);

    try {
      const response = await fetchArticles(username, requestController.signal);

      // A cancelled or superseded request must never commit its response.
      if (
        requestController.signal.aborted ||
        activeRequestController !== requestController
      ) {
        return;
      }

      // Prepare the complete result before making it visible to the stores.
      const profile = createProfile(
        response.message.link,
        response.message.image ?? ''
      );
      const articles = response.message.items;

      state.setResults(username, profile, articles);
    } catch (error: unknown) {
      // Only the request that currently owns the search state may report an
      // error. User cancellation is expected and should not show an error.
      if (activeRequestController !== requestController) {
        return;
      }

      if (!requestController.signal.aborted && !isAbortError(error)) {
        state.setError(
          error instanceof Error
            ? error.message
            : 'Something went wrong while fetching articles.'
        );
      }
    } finally {
      // An older request must not stop the loading indicator for a newer one.
      if (activeRequestController === requestController) {
        activeRequestController = undefined;
        state.setLoading(false);
      }
    }
  }

  function cancel(): void {
    activeRequestController?.abort();
  }

  function destroy(): void {
    const requestController = activeRequestController;
    if (requestController === undefined) return;

    // Detach ownership before aborting so the finishing request cannot mutate
    // shared stores after this component instance has been destroyed.
    activeRequestController = undefined;
    requestController.abort();
    state.setLoading(false);
  }

  return { search, cancel, destroy };
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}
