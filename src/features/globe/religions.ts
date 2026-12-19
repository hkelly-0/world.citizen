// The Religions fill (the globe popup's Religions switch): each country
// coloured by its two largest religious groups in Pew's 2020 estimates
// (src/data/religions.json), as diagonal stripes whose widths follow the two
// groups' shares, or flat in the largest group's colour when the second is
// small (SECOND_RELIGION_MIN_SHARE). Shown and hidden in countryMap.ts, which
// adds this layer to the map's style and draws each country's stripes
// (religionPatternImage) when MapLibre first needs them.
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
  christians: 'hsl(225, 95%, 60%)',
  muslims: 'hsl(135, 85%, 45%)',
  hindus: 'hsl(28, 95%, 55%)',
  buddhists: 'hsl(52, 95%, 55%)',
  jews: 'hsl(260, 95%, 60%)',
  otherReligions: 'hsl(330, 90%, 60%)',
  unaffiliated: 'hsl(0, 0%, 70%)',
}

// A second-largest group under this share (in percent of the population)
// leaves the country flat in its largest group's colour.
const SECOND_RELIGION_MIN_SHARE = 10

// One repeat of the stripes (a stripe of each colour) is about 24 CSS pixels
// wide, measured across the stripes. The stripes run at 45°, so a square tile
// of this side repeats them every side / √2 pixels.
const STRIPE_TILE_SIDE = 34
// The tile is drawn at twice its CSS size, so it stays sharp on phones.
export const STRIPE_PIXEL_RATIO = 2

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

// How a country's stripes are drawn: its largest group, its second-largest
// (null when under SECOND_RELIGION_MIN_SHARE, so the country is flat), and the
// part of each repeat the largest group's stripe takes, from the two groups'
// shares between themselves (1 when flat). Null if Pew leaves the country out.
export type ReligionStripes = {
  largest: ReligionGroup
  second: ReligionGroup | null
  largestWidth: number
}

export function religionStripes(isoAlpha3: string): ReligionStripes | null {
  const shares = RELIGIONS[isoAlpha3]
  if (shares === null || shares === undefined) return null
  const largest = largestReligion(isoAlpha3)
  if (largest === null) return null
  // The largest of the other groups; a tie goes to the group listed first.
  let second: ReligionGroup | null = null
  for (const group of Object.keys(shares) as ReligionGroup[]) {
    if (group === largest) continue
    if (second === null || shares[group] > shares[second]) second = group
  }
  if (second === null || shares[second] < SECOND_RELIGION_MIN_SHARE) {
    return { largest, second: null, largestWidth: 1 }
  }
  const largestWidth = shares[largest] / (shares[largest] + shares[second])
  return { largest, second, largestWidth }
}

// The name of a country's stripes image, as MapLibre knows it.
const PATTERN_PREFIX = 'religion-'

export function religionPatternId(isoAlpha3: string): string {
  return PATTERN_PREFIX + isoAlpha3
}

// The country whose stripes an image name is for, or null if the name isn't
// one of religionPatternId's.
export function countryOfReligionPattern(patternId: string): string | null {
  if (!patternId.startsWith(PATTERN_PREFIX)) return null
  return patternId.slice(PATTERN_PREFIX.length)
}

// A country's stripes as one square tile of RGBA pixels, which MapLibre
// repeats across the country (fill-pattern), drawn at STRIPE_PIXEL_RATIO.
// Null if Pew leaves the country out.
export function religionPatternImage(
  isoAlpha3: string,
): { width: number; height: number; data: Uint8Array } | null {
  const stripes = religionStripes(isoAlpha3)
  if (stripes === null) return null
  const largestColour = rgbOf(RELIGION_COLOURS[stripes.largest])
  const secondColour =
    stripes.second === null ? largestColour : rgbOf(RELIGION_COLOURS[stripes.second])

  const side = STRIPE_TILE_SIDE * STRIPE_PIXEL_RATIO
  const data = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      // How far along one repeat this pixel's centre is, from 0 to 1. Pixels
      // with the same x + y lie on one diagonal, and the tile's edges line up
      // with the next tile's, as x + y wraps around every side pixels.
      const alongRepeat = ((x + y + 1) % side) / side
      const colour = alongRepeat < stripes.largestWidth ? largestColour : secondColour
      const index = (y * side + x) * 4
      data[index] = colour[0]
      data[index + 1] = colour[1]
      data[index + 2] = colour[2]
      data[index + 3] = 255
    }
  }
  return { width: side, height: side, data }
}

// An "hsl(h, s%, l%)" colour from RELIGION_COLOURS as red, green, and blue
// from 0 to 255, as the stripes image needs pixel values.
export function rgbOf(hslColour: string): [number, number, number] {
  const match = /^hsl\((\d+), (\d+)%, (\d+)%\)$/.exec(hslColour)
  if (match === null) throw new Error(`Not an hsl(h, s%, l%) colour: ${hslColour}`)
  const hue = Number(match[1])
  const saturation = Number(match[2]) / 100
  const lightness = Number(match[3]) / 100
  // The usual HSL to RGB conversion (as in the CSS Color specification).
  const chroma = saturation * Math.min(lightness, 1 - lightness)
  function channel(n: number): number {
    const k = (n + hue / 30) % 12
    const value = lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
  }
  return [channel(0), channel(8), channel(4)]
}

// The countries the fill colours: those whose feature carries
// "religionPattern", the name of their stripes image.
export const RELIGION_FILL: { layerId: string; filter: ExpressionSpecification } = {
  layerId: 'country-religion',
  filter: ['has', 'religionPattern'],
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
      // Flat countries get a one-colour image too, so every country is drawn
      // the same way.
      'fill-pattern': ['get', 'religionPattern'],
      'fill-opacity': DATA_FILL_OPACITY,
    },
  }
}
