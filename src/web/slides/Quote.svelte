<script lang="ts">
  import type { Quote } from '../../core/stats/types.ts';
  import { fmtDateTime, quoteText } from '../lib/format.ts';

  let { quote, tilt = -2, lines = 6, compact = false }: { quote: Quote; tilt?: -2 | 2; lines?: number; compact?: boolean } = $props();
</script>

<blockquote class:right={tilt === 2} class:compact>
  <p style:--lines={lines}>{quoteText(quote)}</p>
  <cite>{quote.sender} · {fmtDateTime(quote.ts)}</cite>
</blockquote>

<style>
  blockquote { margin: 1rem 0; padding: 1rem; background: var(--fuchsia); color: #fff; border-radius: 1rem; transform: rotate(-2deg); }
  .right { transform: rotate(2deg); }
  p { margin: 0 0 0.5rem; font-weight: var(--weight-bold); overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--lines); line-clamp: var(--lines); overflow: hidden; }
  .compact { margin: 0.15rem 0; padding: 0.4rem 0.5rem; font-size: 0.75rem; }
  .compact cite { font-size: 0.65rem; }
  .compact p { margin-bottom: 0.15rem; }
  cite { font-size: 0.8rem; opacity: 0.9; font-style: normal; }
</style>
