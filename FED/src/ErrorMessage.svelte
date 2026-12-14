<script lang="ts">
  import { errorMessage } from './AppStore';
</script>

{#if $errorMessage}
  <div class="error-message" role="alert">
    <span class="error-icon" aria-hidden="true">!</span>
    <div>
      <strong>We couldn’t load those stories</strong>
      <p>{$errorMessage}</p>
    </div>
  </div>
{/if}
