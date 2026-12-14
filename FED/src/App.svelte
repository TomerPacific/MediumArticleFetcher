<script lang="ts">
  import Spinner from './Spinner.svelte';
  import UserInput from './UserInput.svelte';
  import ErrorMessage from './ErrorMessage.svelte';
  import UserProfile from './UserProfile.svelte';
  import Articles from './Articles.svelte';
</script>

<div class="app-shell">
  <header class="topbar">
    <a class="brand" href="./" aria-label="Medium Article Finder home">
      <span class="brand-mark" aria-hidden="true">M</span>
      <span class="brand-name">Medium Article Finder</span>
    </a>
    <span class="topbar-note">A better way to explore writers</span>
  </header>

  <main class="page-content">
    <UserInput />
    <Spinner />
    <ErrorMessage />
    <UserProfile />
    <Articles />
  </main>

  <footer class="site-footer">
    <span>Made for curious readers.</span>
    <span>Discover stories. Follow ideas.</span>
  </footer>
</div>
