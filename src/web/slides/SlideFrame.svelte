<script module lang="ts">
  const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Transition params for the n-th child of a slide: rises in 0.6 s, 0.2 s after the previous one. */
  export function rise(n: number): { y: number; duration: number; delay: number } {
    return reduced() ? { y: 0, duration: 0, delay: 0 } : { y: 28, duration: 600, delay: n * 200 };
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  let section: HTMLElement;
  // The previous slide may have been scrolled; scrollIntoView also works inside the admin preview's own scroller.
  onMount(() => section.scrollIntoView());
</script>

<section class="frame" bind:this={section}>
  <div class="blob lime"></div>
  <div class="blob fuchsia"></div>
  <div class="content">{@render children()}</div>
</section>

<style>
  .frame {
    position: relative;
    box-sizing: border-box;
    min-height: 100dvh;
    overflow: hidden;
    background: var(--story-bg);
    display: flex;
    align-items: center;
    padding: 4.5rem 1.5rem 3rem;
  }
  .content { position: relative; z-index: 1; width: 100%; }
  .blob {
    position: absolute;
    width: 22rem;
    height: 22rem;
    border-radius: 50%;
    filter: blur(70px);
    opacity: 0.35;
    animation: drift 14s ease-in-out infinite alternate;
  }
  .lime { background: var(--lime); top: -8rem; left: -9rem; }
  .fuchsia { background: var(--fuchsia); bottom: -9rem; right: -10rem; animation-delay: -7s; }
  @keyframes drift {
    to { transform: translate(3rem, 4rem) scale(1.15); }
  }
  @media (prefers-reduced-motion: reduce) {
    .blob { animation: none; }
  }
</style>
