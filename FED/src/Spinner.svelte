<script lang="ts">
  import { shouldShowSpinner } from './AppStore';
</script>

{#if $shouldShowSpinner}
  <div class="loading-state" role="status" aria-live="polite">
    <span class="loading-spinner" aria-hidden="true"></span>
    <div>
      <strong>Finding stories</strong>
      <p>Fetching the latest publications...</p>
    </div>
  </div>
{/if}
