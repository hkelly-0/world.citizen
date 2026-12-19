// The heatmaps (the globe popup's Area, Population, and IHDI switches): their
// hand-picked colours and the MapLibre layers that draw them. Showing, hiding,
// and rounding them is done in countryMap.ts, which adds these layers to the
// map's style.
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl'
import { countryFacts } from '../../shared/countryFacts'
import {
  AREA_RANGES,
  IHDI_RANGES,
  POPULATION_RANGES,
  type StatRange,
} from '../../shared/statRanges'

// The country group tint over the satellite imagery (the region globe and the
// globe screen's Regions setting), stronger for the region under the
// pointer and the one selected.
export const GROUP_OPACITY = 0.45
export const GROUP_HOVERED_OPACITY = 0.65
export const GROUP_SELECTED_OPACITY = 0.8

// The IHDI colours (the globe screen's IHDI setting): one colour per range in
// IHDI_RANGES, lowest to highest, from dark reddish purple through red,
// orange, yellow, and green to teal. Started from the earlier smooth gradient
// at the IHDI each range is named after (0.2 for "2", and so on), then the
// lowest and the top two were adjusted by hand, so the top ranges no longer
// share that gradient's end green.
const IHDI_RANGE_COLORS = [
  '#6b0f62',
  '#9f193f',
  '#e5262b',
  '#f46021',
  '#ff981e',
  '#ffc92d',
  '#bed338',
  '#3cc23e',
  '#23cfc0',
]
// Every heatmap's opacity, for a country neither hovered nor selected.
const DATA_FILL_BASE_OPACITY = 0.5
// While a data fill (IHDI, population, area, or religions) is on, a hovered or selected
// country is highlighted like a region with Regions on: its own colour gets
// stronger, by the same steps as the group tint, instead of the white or
// yellow overlay, which muddies the fill's colour.
const DATA_FILL_HOVERED_OPACITY = DATA_FILL_BASE_OPACITY + (GROUP_HOVERED_OPACITY - GROUP_OPACITY)
const DATA_FILL_SELECTED_OPACITY = DATA_FILL_BASE_OPACITY + (GROUP_SELECTED_OPACITY - GROUP_OPACITY)

// The population colours (the globe popup's Population switch): one flat
// colour per range in POPULATION_RANGES, smallest to largest, from orange
// through yellow, green, and blue to dark magenta, chosen by hand. Mostly at
// the Regions colours' saturation and lightness (countryGroupColours.json),
// darkening for the largest ranges.
const POPULATION_RANGE_COLORS = [
  'hsl(31, 95%, 55%)',
  'hsl(60, 95%, 55%)',
  'hsl(100, 95%, 55%)',
  'hsl(168, 100%, 55%)',
  'hsl(208, 100%, 52%)',
  'hsl(250, 95%, 55%)',
  'hsl(295, 95%, 35%)',
]

// The area colours (the globe popup's Area switch): one flat colour per range
// in AREA_RANGES, smallest to largest, from light blue through purple,
// magenta, red, and orange to yellow, chosen by hand.
const AREA_RANGE_COLORS = [
  'hsl(206, 100%, 70%)',
  'hsl(255, 100%, 70%)',
  'hsl(299, 100%, 65%)',
  'hsl(0, 100%, 70%)',
  'hsl(30, 95%, 60%)',
  'hsl(55, 95%, 55%)',
]

// A heatmap (the globe popup's Area, Population, and IHDI switches): a fill
// layer colouring each country by a feature property, with one hand-picked
// colour per range. Rounded (setHeatmapsRounded), a country gets its range's
// colour; otherwise the colours blend, each exact at its `colorsExactAt` value.
export type Heatmap = {
  layerId: string
  property: 'areaKm2' | 'population' | 'ihdi'
  // The countries the heatmap colours. A country a shown heatmap leaves out
  // (e.g. one with no IHDI) keeps the usual overlay highlight, so it can
  // still be seen to be selected.
  filter: ExpressionSpecification
  ranges: StatRange[]
  colors: string[]
  colorsExactAt: number[]
  // How the colours blend between their colorsExactAt values.
  scale: 'log' | 'linear'
}

// Where each colour of a log-scale heatmap is exact: at its range's geometric
// middle, so a boundary is a blend of the colours either side. The open-ended
// first and last ranges have no middle, so their colours are exact at the
// smallest and largest country's value.
function logRangeMiddles(property: 'areaKm2' | 'population', ranges: StatRange[]): number[] {
  const values = Object.values(countryFacts).map((facts) => facts[property])
  const smallest = Math.min(...values)
  const largest = Math.max(...values)
  return ranges.map((range, index) => {
    if (index === 0) return smallest
    if (index === ranges.length - 1) return largest
    return Math.sqrt(range.min * ranges[index + 1].min)
  })
}

// Area and population blend on a log scale, as their ranges grow about
// tenfold each.
export const AREA_HEATMAP: Heatmap = {
  layerId: 'country-area',
  property: 'areaKm2',
  filter: ['has', 'areaKm2'],
  ranges: AREA_RANGES,
  colors: AREA_RANGE_COLORS,
  colorsExactAt: logRangeMiddles('areaKm2', AREA_RANGES),
  scale: 'log',
}
export const POPULATION_HEATMAP: Heatmap = {
  layerId: 'country-population',
  property: 'population',
  filter: ['has', 'population'],
  ranges: POPULATION_RANGES,
  colors: POPULATION_RANGE_COLORS,
  colorsExactAt: logRangeMiddles('population', POPULATION_RANGES),
  scale: 'log',
}
// The IHDI blends on a linear scale. Its ranges are bands of the IHDI rounded
// to one decimal, so each colour is exact at the IHDI its range is named
// after: its bound divided by 10 (see IHDI_RANGES). Countries with no IHDI
// carry null and are left out.
export const IHDI_HEATMAP: Heatmap = {
  layerId: 'country-ihdi',
  property: 'ihdi',
  filter: ['!=', ['get', 'ihdi'], null],
  ranges: IHDI_RANGES,
  colors: IHDI_RANGE_COLORS,
  colorsExactAt: IHDI_RANGES.map((range) => Number(range.bound) / 10),
  scale: 'linear',
}
export const HEATMAPS = [AREA_HEATMAP, POPULATION_HEATMAP, IHDI_HEATMAP]

for (const heatmap of HEATMAPS) {
  if (heatmap.colors.length !== heatmap.ranges.length) {
    throw new Error(`The ${heatmap.property} heatmap needs one colour per range`)
  }
  // MapLibre needs the stops in increasing order, which a new smallest or
  // largest country could break.
  for (let index = 1; index < heatmap.colorsExactAt.length; index++) {
    if (!(heatmap.colorsExactAt[index] > heatmap.colorsExactAt[index - 1])) {
      throw new Error(`The ${heatmap.property} heatmap's smooth colour stops are out of order`)
    }
  }
}

// A heatmap's fill colour. Rounded, MapLibre's "step" gives the first colour
// below the second range's minimum, the second colour from there to the third
// range's minimum, and so on. Otherwise "interpolate" blends the colours.
export function heatmapColor(heatmap: Heatmap, rounded: boolean): ExpressionSpecification {
  const { property, ranges, colors, colorsExactAt, scale } = heatmap
  if (rounded) {
    const stops = ranges.slice(1).flatMap((range, index) => [range.min, colors[index + 1]])
    return ['step', ['get', property], colors[0], ...stops]
  }
  if (scale === 'log') {
    const stops = colorsExactAt.flatMap((value, index) => [Math.log(value), colors[index]])
    return ['interpolate', ['linear'], ['ln', ['get', property]], ...stops]
  }
  const stops = colorsExactAt.flatMap((value, index) => [value, colors[index]])
  return ['interpolate', ['linear'], ['get', property], ...stops]
}

// A heatmap's layer, hidden until setHeatmapShown shows it, and rounded, as
// the Round to Ranges switch starts on. Placed above the group tint (added
// under the heatmaps by styleWithGroups) and under the lights and highlights.
export function heatmapLayer(heatmap: Heatmap): LayerSpecification {
  return {
    id: heatmap.layerId,
    type: 'fill',
    source: 'countries',
    layout: { visibility: 'none' },
    filter: heatmap.filter,
    paint: {
      'fill-color': heatmapColor(heatmap, true),
      'fill-opacity': DATA_FILL_OPACITY,
    },
  }
}

// A data fill's opacity, stronger for the hovered and selected country. Also
// used by the Religions fill (religions.ts).
export const DATA_FILL_OPACITY: ExpressionSpecification = [
  'case',
  ['boolean', ['feature-state', 'selected'], false],
  DATA_FILL_SELECTED_OPACITY,
  ['boolean', ['feature-state', 'hovered'], false],
  DATA_FILL_HOVERED_OPACITY,
  DATA_FILL_BASE_OPACITY,
]
