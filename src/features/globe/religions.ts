// The Religions fill (the globe popup's Religions switch): each country
// coloured by its larger religious groups in Pew's 2020 estimates
// (src/data/religions.json), as diagonal stripes whose widths follow the
// groups' shares, or flat in the largest group's colour when no other group is
// large enough (STRIPED_RELIGION_MIN_SHARE). Shown and hidden in countryMap.ts, which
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

// The legend under the globe popup's Religions switch (GlobeSettings.tsx):
// each group's name and colour, in RELIGION_COLOURS' order.
const RELIGION_NAMES: Record<ReligionGroup, string> = {
  christians: 'Christian',
  muslims: 'Muslim',
  hindus: 'Hindu',
  buddhists: 'Buddhist',
  jews: 'Jewish',
  otherReligions: 'Other/Folk religions',
  unaffiliated: 'Unaffiliated',
}

export const RELIGION_LEGEND: { name: string; colour: string }[] = (
  Object.keys(RELIGION_COLOURS) as ReligionGroup[]
).map((group) => ({ name: RELIGION_NAMES[group], colour: RELIGION_COLOURS[group] }))

// Groups with at least this share (in percent of the population) get a stripe.
// The largest group always gets one, so a country with no other group this
// large is flat in its colour.
export const STRIPED_RELIGION_MIN_SHARE = 10

// One repeat of the stripes (a stripe of each colour, however many there are)
// is about 24 CSS pixels wide, measured across the stripes. The stripes run
// at 45°, so a square tile of this side repeats them every side / √2 pixels.
const STRIPE_TILE_SIDE = 34
// The tile is drawn at twice its CSS size, so it stays sharp on phones.
export const STRIPE_PIXEL_RATIO = 2

// One of a country's stripes: its group, and the part of each repeat it takes.
export type ReligionStripe = { group: ReligionGroup; width: number }

// A country's stripes, largest group first: the largest group and every other
// group with at least STRIPED_RELIGION_MIN_SHARE. Their widths follow their
// shares between themselves and add up to 1; a flat country has one stripe of
// width 1. Null if Pew leaves the country out.
export function religionStripes(isoAlpha3: string): ReligionStripe[] | null {
  const shares = RELIGIONS[isoAlpha3]
  if (shares === null || shares === undefined) return null
  // Largest first. The sort keeps ties in religions.json's order (none tie
  // at one decimal place).
  const groupsLargestFirst = (Object.keys(shares) as ReligionGroup[]).sort(
    (a, b) => shares[b] - shares[a],
  )
  const striped = groupsLargestFirst.filter(
    (group, index) => index === 0 || shares[group] >= STRIPED_RELIGION_MIN_SHARE,
  )
  let stripedTotal = 0
  for (const group of striped) stripedTotal += shares[group]
  return striped.map((group) => ({ group, width: shares[group] / stripedTotal }))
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
  const colours = stripes.map((stripe) => rgbOf(RELIGION_COLOURS[stripe.group]))

  const side = STRIPE_TILE_SIDE * STRIPE_PIXEL_RATIO
  const data = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      // How far along one repeat this pixel's centre is, from 0 to 1. Pixels
      // with the same x + y lie on one diagonal, and the tile's edges line up
      // with the next tile's, as x + y wraps around every side pixels.
      const alongRepeat = ((x + y + 1) % side) / side
      // The stripe this falls in: the first whose far edge is past it. The
      // last stripe also takes anything rounding leaves past the others.
      let stripeIndex = 0
      let farEdge = stripes[0].width
      while (alongRepeat >= farEdge && stripeIndex < stripes.length - 1) {
        stripeIndex++
        farEdge += stripes[stripeIndex].width
      }
      const colour = colours[stripeIndex]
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
