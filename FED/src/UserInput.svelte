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
  import { createAuthorSearchController } from './searchController';

  let username = '';

  const searchController = createAuthorSearchController({
    fetchArticles: fetchMediumRSSFeed,
    createProfile: (link, image) => new UserProfile(link, image),
    state: {
      clearPreviousSearchState,
      setLoading: (isLoading) => shouldShowSpinner.set(isLoading),
      setError: (message) => errorMessage.set(message),
      setResults: (searchedUsername, profile, fetchedArticles) => {
        // The API boundary already removes unusable articles. Keep this layer
        // category-agnostic because categories are optional display metadata.
        userName.set(searchedUsername);
        userProfile.set(profile);
        articles.set(fetchedArticles);
      }
    }
  });

  function handleSearchSubmit(event: SubmitEvent): void {
    event.preventDefault();
    void searchController.search(username);
  }

  function cancelSearch(): void {
    searchController.cancel();
  }

  onDestroy(() => searchController.destroy());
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
