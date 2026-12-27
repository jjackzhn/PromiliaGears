import type { CSSProperties } from 'react'

// Sampled from the in-game element marks.
export const ELEMENT_COLOR: Record<string, string> = {
  火: '#ff6363',
  风: '#ff9637',
  地: '#ce875a',
  木: '#a2db52',
  冰: '#5ad7d3',
  水: '#68beff',
  雷: '#708bff',
  光: '#e1ca29',
  暗: '#8b64d9',
  无: '#cbd5e1',
}

export function elementStyle(element: string): CSSProperties {
  const color = ELEMENT_COLOR[element] ?? '#cbd5e1'
  return { color, borderColor: `${color}55`, background: `${color}14` }
}
