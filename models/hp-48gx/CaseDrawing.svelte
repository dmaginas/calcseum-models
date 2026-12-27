<!-- @component Everything that does not move, plain: the case and the front with its two parts, colours of CaseDrawing.cs. -->
<script lang="ts">
  import { caseOutline, drawingSize, frontOutline, lowerPartTop } from './drawing';
</script>

<defs>
  <clipPath id="hp48gx-front">
    <path d={frontOutline} />
  </clipPath>
</defs>
<path d={caseOutline} fill="#4C4E51" />
<g clip-path="url(#hp48gx-front)">
  <rect width={drawingSize.width} height={lowerPartTop} fill="#707978" />
  <rect y={lowerPartTop} width={drawingSize.width} height={drawingSize.height - lowerPartTop} fill="#4F5555" />
</g>
