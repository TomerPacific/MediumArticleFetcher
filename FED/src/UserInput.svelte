<script lang="ts">
  import { onDestroy } from 'svelte';
  import { fetchMediumRSSFeed } from './fetchService';
  import {
    shouldShowSpinner,
    errorMessage,
    userProfile,
    userName,
    articles,
    clearPreviousSearchState
  } from './AppStore';
  import { UserProfile } from './UserProfile';

  let username = '';
  let activeRequestController: AbortController | undefined;

  async function fetchArticlesByUsername(): Promise<void> {
    const searchUsername = username.trim().replace(/^@/, '');
    if (searchUsername.length === 0 || $shouldShowSpinner) {
      return;
    }

    const requestController = new AbortController();
    activeRequestController = requestController;

    // A new search replaces the previous result set. Clear it immediately so
    // a failed or cancelled request cannot leave another author's data visible.
    clearPreviousSearchState();
    $shouldShowSpinner = true;

    try {
      const response = await fetchMediumRSSFeed(searchUsername, requestController.signal);
      if (requestController.signal.aborted || activeRequestController !== requestController) {
        return;
      }

      // Prepare every value before committing the successful response to stores.
      const userData: UserProfile = new UserProfile(response.message.link, response.message.image ?? '');
      const userArticles = response.message.items;

      $userName = searchUsername;
      $userProfile = userData;
      $articles = userArticles;
    } catch (error: unknown) {
      // Ignore errors from a request that no longer owns the search state.
      if (activeRequestController !== requestController) {
        return;
      }

      // Cancelling a search is an expected user action, not an application error.
      if (!isAbortError(error)) {
        $errorMessage = error instanceof Error
          ? error.message
          : 'Something went wrong while fetching articles.';
      }
    } finally {
      if (activeRequestController === requestController) {
        activeRequestController = undefined;
        $shouldShowSpinner = false;
      }
    }
  }

  function handleSearchSubmit(event: SubmitEvent): void {
    event.preventDefault();
    void fetchArticlesByUsername();
  }

  function cancelSearch(): void {
    activeRequestController?.abort();
  }

  function isAbortError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'AbortError'
    );
  }

  onDestroy(() => {
    activeRequestController?.abort();
  });

</script>

<section class="search-hero" aria-labelledby="page-title">
  <div class="hero-copy">
    <p class="eyebrow"><span class="eyebrow-dot"></span> WRITER DISCOVERY</p>
    <h1 id="page-title">Good stories start<br class="desktop-break" /> with <em>good writers.</em></h1>
    <p class="hero-description">
      Find a Medium writer and explore their published stories, all in one place.
    </p>
  </div>

  <form class="search-form" onsubmit={handleSearchSubmit}>
    <label for="username">Medium username</label>
    <div class="search-control">
      <span class="input-prefix" aria-hidden="true">@</span>
      <input
        id="username"
        name="username"
        type="text"
        placeholder="Enter a username"
        bind:value={username}
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        disabled={$shouldShowSpinner}
      />
      {#if $shouldShowSpinner}
        <button
          id="cancel-search"
          class="cancel-button"
          type="button"
          onclick={cancelSearch}
          aria-label="Cancel article search"
        >
          Cancel search
        </button>
      {:else}
        <button
          id="search"
          type="submit"
          disabled={username.trim().replace(/^@/, '').length === 0}
        >
          Find articles <span aria-hidden="true">↗</span>
        </button>
      {/if}
    </div>
    <p class="search-hint">Enter the username only — with or without the @ symbol.</p>
  </form>

  <div class="hero-decoration" aria-hidden="true">
    <span class="decoration-line"></span>
    <span class="decoration-circle"></span>
    <span class="decoration-word">READ<br />MORE</span>
  </div>
</section>
