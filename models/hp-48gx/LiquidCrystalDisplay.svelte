<!--
  @component The display: the picture of 131 × 64 cells in a canvas, the six annunciators above it, or a notice while there
  is no program. Places and colours of LiquidCrystalDisplay.cs of Calcseum. The element of the picture carries it as text in
  `data-pixels`, row by row, 1 = dark, and the annunciators in `data-annunciators`, for the tests.
-->
<script lang="ts">
  import { annunciatorTop, darkColor, displayArea, glassColor, pictureArea, toPercent } from './drawing';
  import { Hp48gxAnnunciators, Hp48gxPicture } from './emulator';

  interface Props {
    picture: Hp48gxPicture | undefined;
  }

  let { picture }: Props = $props();

  /** The notice while there is no program; the menu names the reason. */
  const notice = ['ROM FILE MISSING', 'Choose it in the menu'];

  /**
   * The shapes of the User's Guide, p. 1-2, each 22 high, with the distance from the left edge of the display. The arrows
   * of the shift keys are holes in their rectangles. Without a width of the line, the shape is filled.
   */
  const annunciators: { name: string; flag: number; left: number; line?: number; shape: string }[] = [
    {
      name: 'left shift', flag: Hp48gxAnnunciators.LeftShift, left: 24,
      shape: 'M 2,0 H 41 Q 43,0 43,2 V 20 Q 43,22 41,22 H 2 Q 0,22 0,20 V 2 Q 0,0 2,0 Z '
        + 'M 7,10 L 19,4 V 8.3 H 32 Q 35,8.3 35,11.3 V 22 H 31 V 12 H 19 V 16 Z',
    },
    {
      name: 'right shift', flag: Hp48gxAnnunciators.RightShift, left: 150,
      shape: 'M 2,0 H 41 Q 43,0 43,2 V 20 Q 43,22 41,22 H 2 Q 0,22 0,20 V 2 Q 0,0 2,0 Z '
        + 'M 36,10 L 24,4 V 8.3 H 11 Q 8,8.3 8,11.3 V 22 H 12 V 12 H 24 V 16 Z',
    },
    {
      name: 'alpha', flag: Hp48gxAnnunciators.Alpha, left: 251, line: 4,
      shape: 'M 33,2 C 29,14 23,20 13,20 C 5,20 2,16 2,11 C 2,6 6,2 14,2 C 25,2 25,20 32,20 Q 34,20 35,17',
    },
    {
      name: 'alert', flag: Hp48gxAnnunciators.Alert, left: 349, line: 3,
      shape: 'M 8,1.5 Q -5,11 8,20.5 M 16,5 Q 8,11 16,17 M 32,5 Q 40,11 32,17 M 40,1.5 Q 53,11 40,20.5 '
        + 'M 22.5,11 A 1.5,1.5 0 1 1 25.5,11 A 1.5,1.5 0 1 1 22.5,11 Z',
    },
    {
      name: 'busy', flag: Hp48gxAnnunciators.Busy, left: 471, line: 2.4,
      shape: 'M 1.2,1.2 H 33.8 M 1.2,20.8 H 33.8 M 7,1.2 Q 9,8 17.5,11 Q 26,8 28,1.2 M 7,20.8 Q 9,14 17.5,11 Q 26,14 28,20.8 '
        + 'M 13,8.5 H 22 L 17.5,11 Z M 11,20 L 17.5,17.5 L 24,20 Z',
    },
    {
      name: 'transmitting', flag: Hp48gxAnnunciators.Transmitting, left: 568, line: 2.6,
      shape: 'M 1.5,6.5 L 12,1.3 L 32,11 L 12,20.7 L 1.5,15.5 M 13,11 H 53 M 43,4.5 L 53.5,11 L 43,17.5',
    },
  ];

  const { width, height } = Hp48gxPicture;
  const signTop = annunciatorTop - displayArea.y;
  const visible = $derived(annunciators.filter(({ flag }) => picture?.hasAnnunciator(flag)));

  let canvas: HTMLCanvasElement | undefined = $state();

  /** The picture as text, for the tests. */
  let pixels = $state('');

  /** What the canvas shows, to draw only what has changed. A new canvas is empty. */
  let drawn: { canvas: HTMLCanvasElement; text: string } | undefined;

  const dark = [0x4a, 0x4d, 0x72, 0xff];

  $effect(() => {
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !picture) {
      return;
    }

    let text = '';
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        text += picture.isDark(x, y) ? '1' : '0';
      }
    }

    if (drawn?.canvas === canvas && drawn.text === text) {
      return;
    }

    drawn = { canvas, text };
    pixels = text;
    const image = context.createImageData(width, height);
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '1') {
        image.data.set(dark, 4 * i);
      }
    }

    context.putImageData(image, 0, 0);
  });

  /** The place of the picture in the display, as a share of it. */
  const share = (value: number, whole: number) => `${(100 * value) / whole}%`;
  const canvasPlace = [
    `left: ${share(pictureArea.x - displayArea.x, displayArea.width)}`,
    `top: ${share(pictureArea.y - displayArea.y, displayArea.height)}`,
    `width: ${share(pictureArea.width, displayArea.width)}`,
    `height: ${share(pictureArea.height, displayArea.height)}`,
  ].join('; ');
  const place = Object.entries(toPercent(displayArea)).map(([name, value]) => `${name}: ${value}`).join('; ');
</script>

<div class="display" style={place}>
  <svg viewBox="0 0 {displayArea.width} {displayArea.height}" aria-hidden={picture ? 'true' : undefined}>
    <rect width={displayArea.width} height={displayArea.height} rx="8" fill={glassColor} />
    {#if picture}
      {#each visible as sign (sign.name)}
        <path
          d={sign.shape}
          transform="translate({sign.left} {signTop})"
          data-annunciator={sign.name}
          fill={sign.line ? 'none' : darkColor}
          fill-rule="evenodd"
          stroke={sign.line ? darkColor : undefined}
          stroke-width={sign.line}
        />
      {/each}
    {:else}
      <text x={displayArea.width / 2} y={displayArea.height / 2 - 35} font-size="48">{notice[0]}</text>
      <text x={displayArea.width / 2} y={displayArea.height / 2 + 35} font-size="36">{notice[1]}</text>
    {/if}
  </svg>
  {#if picture}
    <div
      class="picture"
      style={canvasPlace}
      role="img"
      aria-label="Display"
      data-pixels={pixels}
      data-annunciators={picture.annunciators}
    >
      <canvas bind:this={canvas} {width} {height}></canvas>
    </div>
  {/if}
</div>

<style>
  .display {
    position: absolute;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  text {
    fill: #4a4d72;
    font-family: system-ui, sans-serif;
    font-weight: 600;
    text-anchor: middle;
    dominant-baseline: central;
  }

  .picture {
    position: absolute;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: crisp-edges;
    image-rendering: pixelated;
  }
</style>
