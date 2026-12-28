<!--
  @component A message over the calculator, for example why a file was refused. It stays until the user closes it, and as
  long the mouse and the fingers reach no key. The keys of the keyboard come from Calcseum too, so Hp48gx.svelte closes it
  on Enter and Esc.
-->
<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    text: string;
    onclose: () => void;
  }

  let { text, onclose }: Props = $props();

  let dialog: HTMLDialogElement;

  onMount(() => dialog.showModal());

  /** Else the browser closes the dialog also while Esc is held and repeats, before the user can read the text. */
  function keepOpen(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
    }
  }

  /**
   * calcseum.js would keep the browser from pressing the button with Space. A repeat goes on to it, so that a Space that was
   * held before does not press the button.
   */
  function keepSpace(event: KeyboardEvent): void {
    if (event.key === ' ' && !event.repeat) {
      event.stopPropagation();
    }
  }

  /** The browser wants to close it in another way, for example by the back button of a phone. */
  function cancel(event: Event): void {
    event.preventDefault();
    onclose();
  }
</script>

<svelte:window onkeydown={keepOpen} />

<dialog bind:this={dialog} role="alertdialog" aria-label="Message" aria-describedby="message" oncancel={cancel}>
  <p id="message">{text}</p>
  <button type="button" onclick={onclose} onkeydown={keepSpace}>OK</button>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    width: max-content;
    max-width: min(calc(100vw - 16px), 360px);
    max-height: calc(100vh - 16px);
    padding: 16px;
    overflow: auto;
    border: 1px solid #b9b7b1;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 6px 28px rgb(0 0 0 / 45%);
    color: #2b2d31;
    color-scheme: light;
    font: 16px/1.35 system-ui, sans-serif;
  }

  /* The frame is larger than the round case, so a colour would show its corners. */
  dialog::backdrop {
    background: transparent;
  }

  p {
    margin: 0 0 14px;
    overflow-wrap: break-word;
  }

  button {
    display: block;
    min-width: 88px;
    min-height: 40px;
    margin-left: auto;
    font: inherit;
  }
</style>
