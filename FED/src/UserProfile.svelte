<script lang="ts">
  import { userProfile, userName, articles } from './AppStore';
</script>

{#if $userProfile !== undefined}
  <section class="author-card" aria-label="Medium author">
    <div class="author-identity">
      {#if $userProfile.profileImg}
        <img
          class="author-avatar"
          src={$userProfile.profileImg}
          alt={`Avatar for ${$userName}`}
          loading="lazy"
        />
      {:else}
        <div class="author-avatar author-avatar-fallback" aria-hidden="true">
          {$userName.slice(0, 1).toUpperCase() || 'M'}
        </div>
      {/if}
      <div class="author-copy">
        <p class="eyebrow">AUTHOR PROFILE</p>
        <h2>{$userName}</h2>
        <a class="author-link" href={$userProfile.profileLink} target="_blank" rel="noreferrer">
          View Medium profile <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
    <div class="author-stat" aria-label={`${$articles.length} articles found`}>
      <strong>{$articles.length}</strong>
      <span>articles found</span>
    </div>
  </section>
{/if}
