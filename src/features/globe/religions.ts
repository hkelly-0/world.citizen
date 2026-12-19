// The Religions fill (the globe popup's Religions switch): each country
// coloured by its largest religious group in Pew's 2020 estimates
// (src/data/religions.json), flat, however large that group's share. Shown and
// hidden in countryMap.ts, which adds this layer to the map's style.
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl'
import religionsJson from '../../data/religions.json'
import { DATA_FILL_OPACITY } from './heatmaps'

type ReligionShares = {
  christians: number
  muslims: number
  unaffiliated: number
  hindus: number
  buddhists: number
  jews: number
  otherReligions: number
}
export type ReligionGroup = keyof ReligionShares

// Null for the countries Pew leaves out (under 100,000 people).
const RELIGIONS: Record<string, ReligionShares | null> = religionsJson

// One colour per group, chosen by hand, mostly at the Regions colours'
// saturation and lightness (countryGroupColours.json). The unaffiliated are
// grey, as they follow no religion.
const RELIGION_COLOURS: Record<ReligionGroup, string> = {
  christians: 'hsl(215, 95%, 55%)',
  muslims: 'hsl(135, 85%, 45%)',
  hindus: 'hsl(28, 95%, 55%)',
  buddhists: 'hsl(52, 95%, 55%)',
  jews: 'hsl(270, 85%, 62%)',
  otherReligions: 'hsl(325, 90%, 60%)',
  unaffiliated: 'hsl(0, 0%, 70%)',
}

// The country's largest group, or null if Pew leaves it out. A tie goes to
// the group listed first in religions.json (none tie at one decimal place).
export function largestReligion(isoAlpha3: string): ReligionGroup | null {
  const shares = RELIGIONS[isoAlpha3]
  if (shares === null || shares === undefined) return null
  let largest: ReligionGroup | null = null
  for (const group of Object.keys(shares) as ReligionGroup[]) {
    if (largest === null || shares[group] > shares[largest]) largest = group
  }
  return largest
}

// The countries the fill colours: those whose feature carries "religion".
export const RELIGION_FILL: { layerId: string; filter: ExpressionSpecification } = {
  layerId: 'country-religion',
  filter: ['has', 'religion'],
}

// The fill's layer, hidden until setReligionsShown shows it. Placed with the
// heatmaps, above the group tint and under the lights and highlights.
export function religionLayer(): LayerSpecification {
  return {
    id: RELIGION_FILL.layerId,
    type: 'fill',
    source: 'countries',
    layout: { visibility: 'none' },
    filter: RELIGION_FILL.filter,
    paint: {
      // MapLibre's "match" needs a fallback colour, never used as every
      // feature with "religion" has one of the groups listed.
      'fill-color': [
        'match',
        ['get', 'religion'],
        'christians',
        RELIGION_COLOURS.christians,
        'muslims',
        RELIGION_COLOURS.muslims,
        'hindus',
        RELIGION_COLOURS.hindus,
        'buddhists',
        RELIGION_COLOURS.buddhists,
        'jews',
        RELIGION_COLOURS.jews,
        'otherReligions',
        RELIGION_COLOURS.otherReligions,
        RELIGION_COLOURS.unaffiliated,
      ],
      'fill-opacity': DATA_FILL_OPACITY,
    },
  }
}
