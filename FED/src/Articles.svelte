<script lang="ts">
  import { articles, userProfile } from './AppStore';

  function convertTimestampToDate(timestamp: number | undefined): string {
    if (!timestamp) return 'Date unavailable';
    // Some feeds provide seconds while others provide milliseconds.
    const normalizedTimestamp = timestamp < 1000000000000 ? timestamp * 1000 : timestamp;
    const date = new Date(normalizedTimestamp);
    if (Number.isNaN(date.getTime())) return 'Date unavailable';
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  }

  function getCategories(category: string[] | undefined): string[] {
    return category?.filter((value) => value.trim().length > 0).slice(0, 3) ?? [];
  }

  function getExcerpt(content: string | undefined): string {
    if (!content) return '';
    const plainText = content
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    if (plainText.length <= 155) return plainText;
    return `${plainText.slice(0, 152).trimEnd()}…`;
  }
</script>

{#if $userProfile !== undefined}
  <section class="articles-section" aria-labelledby="articles-heading">
    <div class="section-heading">
      <div>
        <p class="eyebrow">THE READING LIST</p>
        <h2 id="articles-heading">Latest stories</h2>
        <p class="section-description">A collection of this writer’s published articles.</p>
      </div>
      <div class="results-count">
        <strong>{$articles.length}</strong>
        <span>{ $articles.length === 1 ? 'STORY' : 'STORIES' }</span>
      </div>
    </div>

    {#if $articles.length > 0}
      <div id="grid-container">
        {#each $articles as article, index (article.id || article.link || index)}
          {@const categories = getCategories(article.category)}
          <article class="article-card">
            <div class="article-card-topline">
              {#if categories.length > 0}
                <div class="article-categories">
                  {#each categories as category}
                    <span class="category-tag">{category}</span>
                  {/each}
                </div>
              {/if}
              <time>
                {convertTimestampToDate(article.published)}
              </time>
            </div>

            <h3>
              <a href={article.link} title={article.title} target="_blank" rel="noreferrer">
                {article.title || 'Untitled story'}
              </a>
            </h3>

            {#if getExcerpt(article.content || article.content_encoded)}
              <p class="article-excerpt">{getExcerpt(article.content || article.content_encoded)}</p>
            {:else}
              <p class="article-excerpt article-excerpt-muted">Open this story on Medium to read more.</p>
            {/if}

            <div class="article-card-footer">
              <a class="read-link" href={article.link} target="_blank" rel="noreferrer">
                Read story <span aria-hidden="true">↗</span>
              </a>
              <span class="article-index">{String(index + 1).padStart(2, '0')}</span>
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <div class="empty-state">
        <span class="empty-state-icon" aria-hidden="true">✳</span>
        <h3>No articles found</h3>
        <p>No usable articles were found in this writer’s feed. Try another username.</p>
      </div>
    {/if}
  </section>
{/if}
