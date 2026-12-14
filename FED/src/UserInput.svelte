<script lang="ts">
  import { fetchMediumRSSFeed } from './fetchService';
  import type { ServerResponse } from './serverResponse';
  import { shouldShowSpinner, errorMessage, userProfile, userName, articles } from './AppStore';
  import { UserProfile } from './UserProfile';
  import type { Article } from './article';

  let username = '';

  function fetchArticlesByUsername() {
    const searchUsername = username.trim().replace(/^@/, '');
    if (searchUsername.length === 0 || $shouldShowSpinner) {
      return;
    }

    $shouldShowSpinner = true;
    $errorMessage = '';

    fetchMediumRSSFeed(searchUsername)
      ?.then(function (response: ServerResponse) {
        $shouldShowSpinner = false;
        const userData: UserProfile = new UserProfile(response.message.link, response.message.image);
        $userName = searchUsername;
        $userProfile = userData;
        $articles = filterArticlesFromResponse(response.message.items || []);
      })
      .catch(function (errMessage) {
        $shouldShowSpinner = false;
        $errorMessage = String(errMessage || 'Something went wrong while fetching articles.');
      });
  }

  function filterArticlesFromResponse(mediumArticles: Article[]): Article[] {
    // If an item does not have a category attribute it is not an article.
    return mediumArticles.filter(function (article: Article) {
      return Object.prototype.hasOwnProperty.call(article, 'category');
    });
  }
</script>

<section class="search-hero" aria-labelledby="page-title">
  <div class="hero-copy">
    <p class="eyebrow"><span class="eyebrow-dot"></span> WRITER DISCOVERY</p>
    <h1 id="page-title">Good stories start<br class="desktop-break" /> with <em>good writers.</em></h1>
    <p class="hero-description">
      Find a Medium writer and explore their published stories, all in one place.
    </p>
  </div>

  <form class="search-form" on:submit|preventDefault={fetchArticlesByUsername}>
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
      <button id="search" type="submit" disabled={$shouldShowSpinner || username.trim().replace(/^@/, '').length === 0}>
        {#if $shouldShowSpinner}
          Searching...
        {:else}
          Find articles <span aria-hidden="true">↗</span>
        {/if}
      </button>
    </div>
    <p class="search-hint">Enter the username only — with or without the @ symbol.</p>
  </form>

  <div class="hero-decoration" aria-hidden="true">
    <span class="decoration-line"></span>
    <span class="decoration-circle"></span>
    <span class="decoration-word">READ<br />MORE</span>
  </div>
</section>
