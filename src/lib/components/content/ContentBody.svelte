<script lang="ts">
  import { parseContent, type InlineSegment } from '$lib/content/format'
  import { Link, Check } from 'lucide-svelte'

  /**
   * `headingIds` (from claimHeadingIds) gives each `### heading` an id, so
   * `[text](#id)` links can jump to it, plus a button that copies its link.
   */
  let {
    body,
    compact = false,
    headingIds,
  }: { body: string; compact?: boolean; headingIds?: string[] } = $props()

  const blocks = $derived(parseContent(body))

  /** Each block's heading id (undefined for non-headings or when ids aren't given). */
  const blockIds = $derived.by(() => {
    let n = 0
    return blocks.map((b) => (b.type === 'h' ? headingIds?.[n++] : undefined))
  })

  let copiedId = $state<string | null>(null)

  async function copyLink(id: string) {
    const url = `${location.origin}${location.pathname}#${id}`
    history.replaceState(history.state, '', `#${id}`)
    try {
      await navigator.clipboard.writeText(url)
      copiedId = id
      setTimeout(() => {
        if (copiedId === id) copiedId = null
      }, 1500)
    } catch {
      // No clipboard access (e.g. insecure origin): the address bar still has the link.
    }
  }
</script>

{#snippet inline(segments: InlineSegment[])}
  {#each segments as seg, i (i)}
    {#if seg.type === 'bold'}
      <strong>{seg.text}</strong>
    {:else if seg.type === 'italic'}
      <em>{seg.text}</em>
    {:else if seg.type === 'link'}
      <!-- Admin-authored URLs, which may be off-site. -->
      <!-- eslint-disable svelte/no-navigation-without-resolve -->
      <a
        href={seg.href}
        target={seg.external ? '_blank' : undefined}
        rel={seg.external ? 'noopener noreferrer' : undefined}>{seg.text}</a
      >
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    {:else}
      {seg.text}
    {/if}
  {/each}
{/snippet}

<div class="content-body" class:content-body-compact={compact}>
  {#each blocks as block, i (i)}
    {#if block.type === 'h'}
      {@const id = blockIds[i]}
      <h4 class="cb-heading" {id}>
        {@render inline(block.inline)}
        {#if id}
          <button
            type="button"
            class="cb-anchor"
            class:cb-anchor-copied={copiedId === id}
            title={copiedId === id ? 'Link copied' : 'Copy link to this heading'}
            aria-label="Copy link to this heading"
            onclick={() => copyLink(id)}
          >
            {#if copiedId === id}<Check size={14} />{:else}<Link size={14} />{/if}
          </button>
        {/if}
      </h4>
    {:else if block.type === 'ul' || block.type === 'ol'}
      <svelte:element this={block.type} class="cb-list cb-{block.type}">
        {#each block.items as item, j (j)}
          <li>{@render inline(item)}</li>
        {/each}
      </svelte:element>
    {:else if block.type === 'note'}
      <div class="cb-note">
        {#each block.lines as line, j (j)}
          {#if j > 0}<br />{/if}{@render inline(line)}
        {/each}
      </div>
    {:else if block.type === 'table'}
      <div class="cb-table-wrap">
        <table class="cb-table">
          {#if block.head}
            <thead>
              <tr>
                {#each block.head as cell, j (j)}
                  <th scope="col">{@render inline(cell)}</th>
                {/each}
              </tr>
            </thead>
          {/if}
          <tbody>
            {#each block.rows as row, j (j)}
              {#if row.type === 'group'}
                <tr class="cb-table-group">
                  <th scope="colgroup" colspan={block.columns}>{@render inline(row.inline)}</th>
                </tr>
              {:else}
                <tr>
                  {#each row.cells as cell, k (k)}
                    <td>{@render inline(cell)}</td>
                  {/each}
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    {:else if block.type === 'p'}
      <p class="cb-para">
        {#each block.lines as line, j (j)}
          {#if j > 0}{/if}{@render inline(line)}
        {/each}
      </p>
    {/if}
  {/each}
</div>

<style src="./ContentBody.css"></style>
