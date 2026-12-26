<!--
  @component Everything that does not move: the case, the frame of the display, and the labels of the front
  (mg880-look.md).
-->
<svelte:options runes />

<script lang="ts">
  import { dark, light } from './drawing';
  import { columns } from './key-places';
  import LineLabel from './LineLabel.svelte';

  /** The outline of the whole device. */
  const caseOutline = 'M 10,0 H 670 Q 680,0 680,10 V 1130 Q 680,1140 670,1140 H 10 Q 0,1140 0,1130 V 10 Q 0,0 10,0 Z';

  const front = { top: 11, bottom: 1129 };

  /** The front is brushed: very faint lines in an uneven, but fixed pattern. */
  const scratches = { light: '', dark: '' };
  for (let i = 0; front.top + 2 + i * 3 < front.bottom; i++) {
    const pattern = (i * i) % 7;
    if (pattern < 3) {
      scratches[pattern === 1 ? 'dark' : 'light'] += `M 1,${front.top + 2 + i * 3} H 679 `;
    }
  }

  /** Around the blue key, AIM, and FIRE. */
  const keyFrames = [
    { x: 43, y: 672, width: 110, height: 107 },
    { x: 285, y: 1004, width: 110, height: 108 },
    { x: 527, y: 1004, width: 110, height: 108 },
  ];

  /** The labels beside the keys: text, column, centre, and width. */
  const keyLabels: [text: string, column: number, y: number, width: number][] = [
    ['MELODY', 0, 662, 65],
    ['GAME', 0, 768, 49],
    ['Si', 1, 671, 14],
    ['Do', 2, 671, 21],
    ['Re', 3, 671, 20],
    ['Fa', 1, 782, 17],
    ['Sol', 2, 782, 24],
    ['La', 3, 782, 17],
    ['Do', 1, 892, 21],
    ['Re', 2, 892, 20],
    ['Mi', 3, 892, 17],
    ['Si', 1, 1003, 14],
    ['La', 2, 994, 17],
    ['ON', 0, 1101, 24],
    ['AIM', 2, 1101, 29],
    ['FIRE', 4, 1101, 32],
  ];
</script>

<defs>
  <!-- The front is rounded off at both sides, 25 units wide. -->
  <linearGradient id="mg880-front">
    <stop offset="0" stop-color="#A3A5A2" />
    <stop offset="0.013" stop-color="#E9EAE6" />
    <stop offset="0.022" stop-color="#E9EAE6" />
    <stop offset="0.037" stop-color="#C8CAC7" />
    <stop offset="0.963" stop-color="#C8CAC7" />
    <stop offset="0.978" stop-color="#E9EAE6" />
    <stop offset="0.987" stop-color="#E9EAE6" />
    <stop offset="1" stop-color="#A3A5A2" />
  </linearGradient>
</defs>

<path id="mg880-outline" d={caseOutline} fill="#22221E" />
<rect y={front.top} width="680" height={front.bottom - front.top} fill="url(#mg880-front)" />
<path d={scratches.light} stroke="#FFF" stroke-opacity="0.07" stroke-linecap="square" />
<path d={scratches.dark} stroke="#000" stroke-opacity="0.025" stroke-linecap="square" />

<rect x="30" y="25" width="620" height="255" rx="18" fill="#B4B6AF" stroke="#6F716C" stroke-width="1.5" />
<rect x="75" y="45" width="530" height="204" rx="10" fill="#191A16" />
<rect x="91" y="62" width="498" height="176" rx="4" fill="#6E776F" />
<path d="M 31.25,301 H 648.75" stroke={dark} stroke-width="2.5" stroke-linecap="square" />
<rect x="30" y="433" width="620" height="10" fill="#7A7458" />

<LineLabel text="Calcseum" x={111.5} y={371.5} width={121} height={21} stroke={3.8} gap={2.2} />
<LineLabel text="ELECTRONIC CALCULATOR" x={290} y={372} width={216} />
<path d="M 412,365 V 379" stroke={dark} stroke-width="2" stroke-linecap="square" />
<LineLabel text="MG-880" x={461} y={372} width={70} height={14} stroke={2.7} gap={2} />

<!-- The badge. Our own drawing in the place of the original one: two notes joined by a beam that rises a little. -->
<path d="M 528,391 H 623 V 403 Q 623,409 617,409 H 534 Q 528,409 528,403 Z" fill="#40609A" />
<rect x="528.75" y="330.75" width="93.5" height="77.5" rx="6" fill="none" stroke="#40609A" stroke-width="1.5" />
<path d="M 561.5,346 L 600.5,340 V 349 L 561.5,355 Z" fill="#E04E0A" />
<path d="M 563,352 V 375 M 599,346 V 369" stroke="#E04E0A" stroke-width="3" stroke-linecap="square" />
<ellipse cx="555.5" cy="376.5" rx="9" ry="7" fill="#E04E0A" />
<ellipse cx="591.5" cy="370.5" rx="9" ry="7" fill="#E04E0A" />
<LineLabel text="GAME" x={576.5} y={400} width={72} height={11} color={light} stroke={2} gap={6} />

<LineLabel text="GAME" x={318.5} y={496} width={49} color="#7483A0" />
<LineLabel text="AUTO POWER-OFF" x={551.5} y={497} width={147} />

{#each keyFrames as { x, y, width, height } (x)}
  <rect x={x + 0.75} y={y + 0.75} width={width - 1.5} height={height - 1.5} fill="none" stroke="#40609A" stroke-width="1.5" />
{/each}
{#each keyLabels as [text, column, y, width] (`${column} ${y}`)}
  <LineLabel {text} x={columns[column]!} {y} {width} />
{/each}
