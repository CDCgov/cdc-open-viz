export const SPARKLINE_CSV = `Time Period,Outreach Participants,Group
01/01/2016,10,A
02/01/2016,14,B
03/01/2016,12,A
04/01/2016,18,B
05/01/2016,17,A
06/01/2016,25,B`

export const getSparklineState = (root: HTMLElement) => {
  const sparkline = root.querySelector<SVGSVGElement>('svg.sparkline')
  const line = sparkline?.querySelector<SVGPathElement>('.sparkline-group > path[marker-end]')
  const arrow = sparkline?.querySelector<SVGMarkerElement>('marker#arrow--0')

  return {
    path: line?.getAttribute('d') || '',
    pointCount: (line?.getAttribute('d')?.match(/[ML]/g) || []).length,
    stroke: line?.getAttribute('stroke') || '',
    arrowFill: arrow?.getAttribute('fill') || '',
    ticks: Array.from(sparkline?.querySelectorAll<SVGTextElement>('.visx-axis-tick text') || []).map(
      label => label.textContent?.replace(/\s+/g, ' ').trim() || ''
    )
  }
}
