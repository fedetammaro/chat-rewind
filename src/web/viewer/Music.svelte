<script lang="ts">
  import { onMount } from 'svelte';
  import { audioType } from '../../core/audio.ts';
  import { MESSAGES } from '../lib/copy.ts';

  let { load, muted = $bindable(false) }: { load: (signal: AbortSignal) => Promise<Uint8Array<ArrayBuffer> | undefined>; muted?: boolean } = $props();
  let url = $state('');
  let audio: HTMLAudioElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let playing = $state(false); // from the element's events: bind:paused would drive playback
  const silent = $derived(muted || !playing);

  onMount(() => {
    let gone = false;
    let made = '';
    const download = new AbortController();
    load(download.signal).then((bytes) => {
      const type = bytes && audioType(bytes);
      if (gone || !type) return;
      made = URL.createObjectURL(new Blob([bytes], { type }));
      url = made;
    }).catch(() => {
      // Silent on purpose: the rewind works without music. Not logged, since the cause may carry key material.
    });
    return () => {
      gone = true;
      download.abort();
      if (made) URL.revokeObjectURL(made);
    };
  });

  // Synchronous, so that a call from a click or key press counts as the user's own: iPhones refuse sound otherwise.
  function play(): void {
    if (!audio?.paused || document.hidden) return;
    audio.play().catch(() => {
      // Refused before a tap, or interrupted: the next tap tries again.
    });
  }

  // The button's own touches and keys are left to its click: starting the sound first would make that click mute it.
  function retry(e: Event): void {
    if (!button?.contains(e.target as Node)) play();
  }

  function toggle(): void {
    if (!silent) { muted = true; return; }
    muted = false;
    if (audio) audio.muted = false; // now, not at the next flush: play() must already be unmuted inside this tap
    play();
  }

  function start(node: HTMLAudioElement) {
    audio = node;
    play();
    return { destroy: () => node.pause() };
  }
</script>

<!-- touchend too: iOS sends no click to the window for a tap on plain background. -->
<svelte:window onclick={retry} ontouchend={retry} onkeydown={retry} />
<svelte:document onvisibilitychange={() => { if (document.hidden) audio?.pause(); else play(); }} />

{#if url}
  <audio src={url} loop bind:muted use:start onplay={() => { playing = true; }} onpause={() => { playing = false; }}></audio>
  <button type="button" class="music" aria-label={silent ? MESSAGES.unmuteMusic : MESSAGES.muteMusic} bind:this={button} onclick={toggle}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      <path d={silent ? 'M16 9l6 6M22 9l-6 6' : 'M16 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12'} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  </button>
{/if}

<style>
  .music { position: fixed; right: 0.75rem; bottom: calc(0.75rem + env(safe-area-inset-bottom)); z-index: 5; display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 1px solid rgba(255, 255, 255, 0.6); border-radius: 50%; background: rgba(0, 0, 0, 0.65); color: #fff; cursor: pointer; }
  .music:focus-visible { outline: 3px solid var(--lime, #c6ff00); outline-offset: 2px; }
</style>
