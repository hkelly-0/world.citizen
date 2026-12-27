import {
  Map as MapLibreMap,
  Point,
  setWorkerUrl,
  type ExpressionSpecification,
  type LayerSpecification,
  type PaddingOptions,
  type PointLike,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre prepares map tiles in a background worker. It looks for the worker
// script next to its own file, which doesn't exist once Vite has bundled the
// app, so Vite copies the script and we tell MapLibre where it is.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import { loadCountryShapes, wholeCountryGeometry } from '../../shared/countries'
import { countryFacts } from '../../shared/countryFacts'
import groupColoursJson from '../../data/countryGroupColours.json'
import {
  borderLineFeatures,
  DISPUTED_BORDERS,
  SHAPES_WITH_DISPUTED_BORDERS,
} from './disputedBorders'
import { hasPoleEdges, outlineWithoutPoleEdges, prepareGeometryForFlatMap } from './flatMapGeometry'
import { focusZoomFor, WIDE_SCREEN_MIN_PX } from './focusZoom'
import {
  AREA_HEATMAP,
  GROUP_HOVERED_OPACITY,
  GROUP_OPACITY,
  GROUP_SELECTED_OPACITY,
  HEATMAPS,
  heatmapColor,
  heatmapLayer,
  IHDI_HEATMAP,
  POPULATION_HEATMAP,
} from './heatmaps'
import { mainLandmassCentre, mainLandmassWidthKm } from './mainLandmass'
import {
  POPULATION_MAX_DETAIL_ZOOM,
  POPULATION_TILES,
  SATELLITE_CLOSE_DETAIL_ZOOM,
  SATELLITE_DETAIL_TILES,
  SATELLITE_DETAIL_ZOOM,
  SATELLITE_MAX_DETAIL_ZOOM,
  SATELLITE_TILES,
} from './mapTiles'
import {
  countryOfReligionPattern,
  RELIGION_FILL,
  religionLayer,
  religionPatternId,
  religionPatternImage,
  religionStripes,
  STRIPE_PIXEL_RATIO,
} from './religions'
import { regionBounds, regionCentre, regionWidthKm } from './regionBounds'
import {
  chooseTappedIndex,
  distanceToOutlinePx,
  tapBufferPxFor,
  VERY_SMALL_AREA_KM2,
  type ScreenPoint,
} from './tapBuffer'
import { PolarCapsLayer } from './polarCapsLayer'
import { panOnTrackpadSwipe } from './trackpadSwipe'
import { zoomLimitsFor } from './zoomLimits'

setWorkerUrl(maplibreWorkerUrl)

// Phones and tablets can't hover, so hover highlighting is only set up on
// devices with a mouse or trackpad.
const CAN_HOVER = window.matchMedia('(hover: hover)').matches

// Higher pixel ratios look marginally sharper but are slow in Android WebView.
// 1.5 made the population lights look blocky on phones.
const MAX_PIXEL_RATIO = 2

// How far a trackpad pinch zooms. Twice MapLibre's default (1 / 100), which
// zooms only about half as far as the fingers move.
const TRACKPAD_ZOOM_RATE = 1 / 50

// Only shown where the background imagery doesn't reach (beyond about 85°N/S).
const OCEAN_COLOR = '#16324f'
const HOVERED_COLOR = '#ffffff'
const HOVERED_OPACITY = 0.2
const SELECTED_COLOR = '#ffc83c'
const SELECTED_OPACITY = 0.45
// Used by the flashcards' "select the country" question.
const CORRECT_COLOR = '#3fb950'
// The same red as --wrong-red in index.css (MapLibre can't read CSS variables).
const WRONG_COLOR = '#f85149'
const ANSWER_OPACITY = 0.55
// The borders globe's country: a yellow closer to white than the selection's
// SELECTED_COLOR, and fainter.
const HIGHLIGHTED_COLOR = '#ffde3c'
const HIGHLIGHTED_OPACITY = SELECTED_OPACITY * 0.75
const BORDER_COLOR = 'rgba(255, 255, 255, 0.7)'
const BORDER_WIDTH = 0.8
// The borders globe's country (thickenBorders).
const THICK_BORDER_WIDTH = BORDER_WIDTH * 2
// Disputed borders (DISPUTED_BORDERS in disputedBorders.ts) are dashed: dash
// and gap lengths in line widths.
const DISPUTED_BORDER_DASH = [4, 3]
// Every land border is drawn twice, once from each side, so it shows at about
// 0.91 opacity (two layers of 0.7). A dashed border is drawn once, so it
// starts there to look as bright.
const DISPUTED_BORDER_COLOR = 'rgba(255, 255, 255, 0.91)'
// Every layer that draws borders, for dimming and hiding them together.
const BORDER_LAYER_IDS = ['country-borders', 'border-lines-solid', 'border-lines-dashed']
// Each border layer's filter, kept here so showBordersOnlyOf can narrow them.
const COUNTRY_BORDERS_FILTER: ExpressionSpecification = [
  '!=',
  ['get', 'bordersDrawnSeparately'],
  true,
]
const SOLID_BORDER_LINES_FILTER: ExpressionSpecification = ['==', ['get', 'disputed'], false]
const DASHED_BORDER_LINES_FILTER: ExpressionSpecification = ['==', ['get', 'disputed'], true]

// The imagery and the ocean beyond it are dimmed so the lights stand out, and
// so do the globe screen's other data layers (setImageryDimmed).
const DIMMED_SATELLITE_BRIGHTNESS = 0.45
const DIMMED_OCEAN_COLOR = '#030810'
// MapLibre's default, undimmed.
const FULL_SATELLITE_BRIGHTNESS = 1
// Fainter borders, so they don't compete with the lights.
const POPULATION_BORDER_OPACITY = 0.6
const FULL_BORDER_OPACITY = 1

// The map is a globe when zoomed out and blends into a flat map between these
// zoom levels. MapLibre's built-in 'globe' only goes flat at zoom 11-12, which
// is further in than the 1:50m borders have detail for.
const GLOBE_UNTIL_ZOOM = 5
const FLAT_FROM_ZOOM = 7

// The 1:50m borders have no extra detail past about this zoom level, so
// MapLibre stops cutting finer tiles and enlarges these ones instead.
const BORDERS_MAX_DETAIL_ZOOM = 8

// Full-detail borders: MapLibre simplifies them itself for each zoom level.
export const COUNTRY_SHAPES = loadCountryShapes()

// Each group's colour, keyed by group id, saved by
// scripts/make-country-group-colours.mjs.
const GROUP_COLOURS: Record<string, string> = groupColoursJson

// The "country-fills" overlay's opacity. `coloredByDataFill` matches the
// countries a shown data fill colours (null when none is shown): those get
// no hover or selection overlay, as the data fill highlights them itself.
function countryFillsOpacity(
  coloredByDataFill: ExpressionSpecification | null,
): ExpressionSpecification {
  const selectedOpacity: ExpressionSpecification | number =
    coloredByDataFill === null ? SELECTED_OPACITY : ['case', coloredByDataFill, 0, SELECTED_OPACITY]
  const hoveredOpacity: ExpressionSpecification | number =
    coloredByDataFill === null ? HOVERED_OPACITY : ['case', coloredByDataFill, 0, HOVERED_OPACITY]
  return [
    'case',
    ['boolean', ['feature-state', 'correct'], false],
    ANSWER_OPACITY,
    ['boolean', ['feature-state', 'wrong'], false],
    // "wrongFadeIn" (0 to 1) lets the red fade in; MapLibre doesn't
    // animate feature-state changes itself.
    ['*', ANSWER_OPACITY, ['coalesce', ['feature-state', 'wrongFadeIn'], 1]],
    ['boolean', ['feature-state', 'highlighted'], false],
    HIGHLIGHTED_OPACITY,
    ['boolean', ['feature-state', 'selected'], false],
    selectedOpacity,
    ['boolean', ['feature-state', 'hovered'], false],
    hoveredOpacity,
    0,
  ]
}

// MapLibre needs GeoJSON. Each feature's id is its index in COUNTRY_SHAPES, so
// a tapped feature can be turned back into its CountryShape. The 197 countries
// carry their group's id and colour as "groupId" and "groupColour", and their
// real or else estimated IHDI as "ihdi" (null if they have neither), and their
// "population" and "areaKm2", and those Pew covers the name of their
// religion stripes image as "religionPattern"; other map areas have none of these. Shapes with a disputed border carry
// "bordersDrawnSeparately", as BORDER_LINE_FEATURES draws their outlines; so
// does Antarctica, whose polygon has added edges along the pole.
const COUNTRY_FEATURES: FeatureCollection = {
  type: 'FeatureCollection',
  features: COUNTRY_SHAPES.map((shape, index) => {
    const facts = shape.isoAlpha3 === null ? undefined : countryFacts[shape.isoAlpha3]
    const religionPattern =
      shape.isoAlpha3 === null || religionStripes(shape.isoAlpha3) === null
        ? null
        : religionPatternId(shape.isoAlpha3)
    const geometry = prepareGeometryForFlatMap(shape.geometry)
    const bordersDrawnSeparately =
      SHAPES_WITH_DISPUTED_BORDERS.has(shape.name) || hasPoleEdges(geometry)
    return {
      type: 'Feature',
      id: index,
      geometry,
      properties: {
        ...(facts === undefined
          ? {}
          : {
              groupId: facts.groupId,
              groupColour: GROUP_COLOURS[facts.groupId],
              ihdi: facts.ihdi ?? facts.ihdiEstimate,
              population: facts.population,
              areaKm2: facts.areaKm2,
            }),
        ...(religionPattern === null ? {} : { religionPattern }),
        ...(bordersDrawnSeparately ? { bordersDrawnSeparately: true } : {}),
      },
    }
  }),
}

// Antarctica's outline, without the edges that close its polygon along the
// pole. Has the same properties as the solid lines from borderLineFeatures.
const POLE_SHAPE_LINE_FEATURES: Feature[] = COUNTRY_SHAPES.flatMap((shape, index) => {
  const { geometry } = COUNTRY_FEATURES.features[index]
  if (!hasPoleEdges(geometry)) return []
  return outlineWithoutPoleEdges(geometry).map((line) => ({
    type: 'Feature' as const,
    geometry: line,
    properties: { disputed: false, shape: shape.name, partner: '' },
  }))
})

// The outlines of the shapes with a disputed border, with those borders
// dashed and drawn once (see borderLineFeatures). Made from the same prepared
// outlines as COUNTRY_FEATURES, so they line up exactly. Also holds
// Antarctica's outline.
const BORDER_LINE_FEATURES: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    ...borderLineFeatures(
      COUNTRY_SHAPES.map((shape, index) => ({
        name: shape.name,
        geometry: COUNTRY_FEATURES.features[index].geometry,
      })),
      DISPUTED_BORDERS,
    ),
    ...POLE_SHAPE_LINE_FEATURES,
  ],
}

// The positions in COUNTRY_SHAPES of each group's countries, by group id.
const GROUP_INDICES = new Map<string, number[]>()
COUNTRY_SHAPES.forEach((shape, index) => {
  const facts = shape.isoAlpha3 === null ? undefined : countryFacts[shape.isoAlpha3]
  if (facts === undefined) return
  GROUP_INDICES.set(facts.groupId, [...(GROUP_INDICES.get(facts.groupId) ?? []), index])
})

// Every group's id, for tinting all of them.
export const ALL_GROUP_IDS = [...GROUP_INDICES.keys()]

// The positions in COUNTRY_SHAPES of the group's countries.
export function countryIndicesInGroup(groupId: string): number[] {
  return GROUP_INDICES.get(groupId) ?? []
}

// The positions in COUNTRY_SHAPES of everything that counts as the country in
// the flashcards: its own shape and its far-off parts (e.g. French Guiana for
// France). The country's own shape comes first.
export function shapeIndicesOfCountry(isoAlpha3: string): number[] {
  const indices: number[] = []
  COUNTRY_SHAPES.forEach((shape, index) => {
    if (shape.isoAlpha3 === isoAlpha3) indices.unshift(index)
    else if (shape.partOf === isoAlpha3) indices.push(index)
  })
  return indices
}

// The outline that frames the shape when the globe flies to it: for a country,
// its whole outline including far-off parts (so France frames the same with
// French Guiana split off, as its picture does); otherwise the shape's own
// outline.
function framedGeometry(countryIndex: number): Geometry {
  const shape = COUNTRY_SHAPES[countryIndex]
  return shape.isoAlpha3 === null
    ? shape.geometry
    : wholeCountryGeometry(COUNTRY_SHAPES, shape.isoAlpha3)
}

// The group id of the country at this position in COUNTRY_SHAPES, or null
// for map areas outside the 197 countries.
export function groupIdOfCountry(countryIndex: number): string | null {
  const isoAlpha3 = COUNTRY_SHAPES[countryIndex].isoAlpha3
  return (isoAlpha3 === null ? undefined : countryFacts[isoAlpha3]?.groupId) ?? null
}

// Positions in COUNTRY_SHAPES of the countries that get a tap buffer.
const VERY_SMALL_INDICES = new Set<number>()
COUNTRY_SHAPES.forEach((shape, index) => {
  const facts = shape.isoAlpha3 === null ? undefined : countryFacts[shape.isoAlpha3]
  if (facts !== undefined && facts.areaKm2 < VERY_SMALL_AREA_KM2) VERY_SMALL_INDICES.add(index)
})

const MAP_STYLE: StyleSpecification = {
  version: 8,
  projection: {
    type: [
      'interpolate',
      ['linear'],
      ['zoom'],
      GLOBE_UNTIL_ZOOM,
      'vertical-perspective',
      FLAT_FROM_ZOOM,
      'mercator',
    ],
  },
  sources: {
    countries: {
      type: 'geojson',
      data: COUNTRY_FEATURES,
      maxzoom: BORDERS_MAX_DETAIL_ZOOM,
    },
    'border-lines': {
      type: 'geojson',
      data: BORDER_LINE_FEATURES,
      maxzoom: BORDERS_MAX_DETAIL_ZOOM,
    },
    satellite: {
      type: 'raster',
      tiles: [SATELLITE_TILES],
      tileSize: 256,
      maxzoom: SATELLITE_MAX_DETAIL_ZOOM,
    },
    // With minzoom, nothing is requested until zoomed in this far.
    'satellite-detail': {
      type: 'raster',
      tiles: [SATELLITE_DETAIL_TILES],
      tileSize: 256,
      minzoom: SATELLITE_DETAIL_ZOOM,
      maxzoom: SATELLITE_DETAIL_ZOOM,
    },
    'satellite-close-detail': {
      type: 'raster',
      tiles: [SATELLITE_DETAIL_TILES],
      tileSize: 256,
      minzoom: SATELLITE_CLOSE_DETAIL_ZOOM,
      maxzoom: SATELLITE_CLOSE_DETAIL_ZOOM,
    },
    population: {
      type: 'raster',
      tiles: [POPULATION_TILES],
      tileSize: 256,
      maxzoom: POPULATION_MAX_DETAIL_ZOOM,
    },
  },
  layers: [
    { id: 'ocean', type: 'background', paint: { 'background-color': OCEAN_COLOR } },
    { id: 'satellite-imagery', type: 'raster', source: 'satellite' },
    { id: 'satellite-detail-imagery', type: 'raster', source: 'satellite-detail' },
    { id: 'satellite-close-detail-imagery', type: 'raster', source: 'satellite-close-detail' },
    // Only one is shown at a time (turnOffOtherFills in GlobeView.tsx).
    heatmapLayer(AREA_HEATMAP),
    heatmapLayer(POPULATION_HEATMAP),
    heatmapLayer(IHDI_HEATMAP),
    religionLayer(),
    {
      // Hidden (so no tiles load) until setPopulationShown shows it.
      id: 'population-lights',
      type: 'raster',
      source: 'population',
      layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 0 },
    },
    {
      // Invisible unless hovered or selected, so the imagery shows through.
      // It is still used to find which country was tapped.
      id: 'country-fills',
      type: 'fill',
      source: 'countries',
      paint: {
        // Highlighting uses MapLibre's "feature state", which recolours a
        // country without rebuilding any map data.
        'fill-color': [
          'case',
          ['boolean', ['feature-state', 'correct'], false],
          CORRECT_COLOR,
          ['boolean', ['feature-state', 'wrong'], false],
          WRONG_COLOR,
          ['boolean', ['feature-state', 'highlighted'], false],
          HIGHLIGHTED_COLOR,
          ['boolean', ['feature-state', 'selected'], false],
          SELECTED_COLOR,
          HOVERED_COLOR,
        ],
        'fill-opacity': countryFillsOpacity(null),
      },
    },
    {
      // Every outline but those of the shapes with a disputed border and
      // Antarctica's, which the two layers below draw.
      id: 'country-borders',
      type: 'line',
      source: 'countries',
      filter: COUNTRY_BORDERS_FILTER,
      paint: { 'line-color': BORDER_COLOR, 'line-width': BORDER_WIDTH },
    },
    {
      id: 'border-lines-solid',
      type: 'line',
      source: 'border-lines',
      filter: SOLID_BORDER_LINES_FILTER,
      paint: { 'line-color': BORDER_COLOR, 'line-width': BORDER_WIDTH },
    },
    {
      id: 'border-lines-dashed',
      type: 'line',
      source: 'border-lines',
      filter: DASHED_BORDER_LINES_FILTER,
      paint: {
        'line-color': DISPUTED_BORDER_COLOR,
        'line-width': BORDER_WIDTH,
        'line-dasharray': DISPUTED_BORDER_DASH,
      },
    },
  ],
}

// The style with countries tinted by their group's colour, between the
// imagery and the highlights: only the groups in `tintedGroupIds`. The feature
// states "groupHovered" and "groupSelected" (set on all of a group's countries
// by setGroupFeatureState) strengthen it.
// The tint can start hidden and be shown later with setGroupTintShown.
function styleWithGroups(tintedGroupIds: string[], isTintShown: boolean): StyleSpecification {
  const groupsLayer: LayerSpecification = {
    id: 'country-groups',
    type: 'fill',
    source: 'countries',
    layout: { visibility: isTintShown ? 'visible' : 'none' },
    filter: ['in', ['get', 'groupId'], ['literal', tintedGroupIds]],
    paint: {
      'fill-color': ['get', 'groupColour'],
      'fill-opacity': [
        'case',
        ['boolean', ['feature-state', 'groupSelected'], false],
        GROUP_SELECTED_OPACITY,
        ['boolean', ['feature-state', 'groupHovered'], false],
        GROUP_HOVERED_OPACITY,
        GROUP_OPACITY,
      ],
    },
  }
  return {
    ...MAP_STYLE,
    layers: MAP_STYLE.layers.flatMap((layer) =>
      layer.id === 'satellite-close-detail-imagery' ? [layer, groupsLayer] : [layer],
    ),
  }
}

// Shows or hides the group tint of a map created with tintedGroupIds.
export function setGroupTintShown(map: MapLibreMap, shown: boolean) {
  map.setLayoutProperty('country-groups', 'visibility', shown ? 'visible' : 'none')
}

// Colours every heatmap flat by range (rounded, as the map starts), or
// smoothly between the ranges' colours.
export function setHeatmapsRounded(map: MapLibreMap, rounded: boolean) {
  for (const heatmap of HEATMAPS) {
    map.setPaintProperty(heatmap.layerId, 'fill-color', heatmapColor(heatmap, rounded))
  }
}

// Shows or hides the fills coloured by each country's IHDI.
export function setIhdiShown(map: MapLibreMap, shown: boolean) {
  setDataFillShown(map, IHDI_HEATMAP, shown)
}

// Shows or hides the fills coloured by each country's population.
export function setPopulationHeatmapShown(map: MapLibreMap, shown: boolean) {
  setDataFillShown(map, POPULATION_HEATMAP, shown)
}

// Shows or hides the fills coloured by each country's area.
export function setAreaHeatmapShown(map: MapLibreMap, shown: boolean) {
  setDataFillShown(map, AREA_HEATMAP, shown)
}

// Shows or hides the fills striped by each country's larger religious groups.
export function setReligionsShown(map: MapLibreMap, shown: boolean) {
  setDataFillShown(map, RELIGION_FILL, shown)
}

// Every fill coloured by a country's data: the heatmaps and Religions.
const DATA_FILLS: { layerId: string; filter: ExpressionSpecification }[] = [
  ...HEATMAPS,
  RELIGION_FILL,
]

// Shows or hides a data fill, then takes the hover and selection overlay off
// the countries that any shown data fill colours, as those highlight them
// themselves (DATA_FILL_OPACITY in heatmaps.ts).
function setDataFillShown(
  map: MapLibreMap,
  fill: { layerId: string; filter: ExpressionSpecification },
  shown: boolean,
) {
  map.setLayoutProperty(fill.layerId, 'visibility', shown ? 'visible' : 'none')
  const shownFilters = DATA_FILLS.filter(
    (other) => map.getLayoutProperty(other.layerId, 'visibility') === 'visible',
  ).map((other) => other.filter)
  const coloredByDataFill: ExpressionSpecification | null =
    shownFilters.length === 0 ? null : ['any', ...shownFilters]
  map.setPaintProperty('country-fills', 'fill-opacity', countryFillsOpacity(coloredByDataFill))
}

// Dims the satellite imagery and darkens the ocean, or undoes both. The globe
// screen dims them while any of its data layers is on, the lights included.
export function setImageryDimmed(map: MapLibreMap, dimmed: boolean) {
  polarCapsLayers
    .get(map)
    ?.setBrightness(dimmed ? DIMMED_SATELLITE_BRIGHTNESS : FULL_SATELLITE_BRIGHTNESS)
  for (const layerId of [
    'satellite-imagery',
    'satellite-detail-imagery',
    'satellite-close-detail-imagery',
  ]) {
    map.setPaintProperty(
      layerId,
      'raster-brightness-max',
      dimmed ? DIMMED_SATELLITE_BRIGHTNESS : FULL_SATELLITE_BRIGHTNESS,
    )
  }
  map.setPaintProperty('ocean', 'background-color', dimmed ? DIMMED_OCEAN_COLOR : OCEAN_COLOR)
}

// Shows the population lights and fades the borders around them, or undoes
// both. The imagery is dimmed separately (setImageryDimmed).
export function setPopulationShown(map: MapLibreMap, shown: boolean) {
  map.setLayoutProperty('population-lights', 'visibility', shown ? 'visible' : 'none')
  for (const layerId of BORDER_LAYER_IDS) {
    map.setPaintProperty(
      layerId,
      'line-opacity',
      shown ? POPULATION_BORDER_OPACITY : FULL_BORDER_OPACITY,
    )
  }
}

// Hides the white country borders (Name every country), so neighbouring
// highlights join seamlessly. Call once the map has loaded.
export function hideBorders(map: MapLibreMap) {
  for (const layerId of BORDER_LAYER_IDS) map.setLayoutProperty(layerId, 'visibility', 'none')
  // Antialiasing softens each fill's edge, so where two see-through
  // highlights meet, their soft edges overlap into a brighter line. Without
  // it they meet exactly, at the cost of slightly jagged coastlines.
  map.setPaintProperty('country-fills', 'fill-antialias', false)
}

// After hideBorders, shows the white borders of only these countries (and
// their far-off parts), e.g. Name every country's hints; none for an empty
// list. Covers every layer in BORDER_LAYER_IDS, matched as thickenBorders
// does. Call once the map has loaded.
export function showBordersOnlyOf(map: MapLibreMap, isoAlpha3Codes: string[]) {
  const indices = isoAlpha3Codes.flatMap(shapeIndicesOfCountry)
  const names = indices.map((index) => COUNTRY_SHAPES[index].name)
  map.setFilter('country-borders', [
    'all',
    COUNTRY_BORDERS_FILTER,
    ['in', ['id'], ['literal', indices]],
  ])
  const isLineOfShown: ExpressionSpecification = [
    'any',
    ['in', ['get', 'shape'], ['literal', names]],
    ['in', ['get', 'partner'], ['literal', names]],
  ]
  map.setFilter('border-lines-solid', ['all', SOLID_BORDER_LINES_FILTER, isLineOfShown])
  map.setFilter('border-lines-dashed', ['all', DASHED_BORDER_LINES_FILTER, isLineOfShown])
  for (const layerId of BORDER_LAYER_IDS) map.setLayoutProperty(layerId, 'visibility', 'visible')
}

// Draws the outline of the country (and its far-off parts) THICK_BORDER_WIDTH
// wide, the rest staying BORDER_WIDTH. Covers every layer in
// BORDER_LAYER_IDS: the polygon outlines by feature id, and the separately
// drawn lines by the shapes they separate, as a dashed border is drawn from
// only one of its two shapes. Call once the map has loaded.
export function thickenBorders(map: MapLibreMap, isoAlpha3: string) {
  const indices = shapeIndicesOfCountry(isoAlpha3)
  const names = indices.map((index) => COUNTRY_SHAPES[index].name)
  map.setPaintProperty('country-borders', 'line-width', [
    'case',
    ['in', ['id'], ['literal', indices]],
    THICK_BORDER_WIDTH,
    BORDER_WIDTH,
  ])
  for (const layerId of ['border-lines-solid', 'border-lines-dashed']) {
    map.setPaintProperty(layerId, 'line-width', [
      'case',
      [
        'any',
        ['in', ['get', 'shape'], ['literal', names]],
        ['in', ['get', 'partner'], ['literal', names]],
      ],
      THICK_BORDER_WIDTH,
      BORDER_WIDTH,
    ])
  }
}

// Sets a feature state (e.g. { groupHovered: true }) on every country of the
// group, so the whole region is highlighted together.
export function setGroupFeatureState(
  map: MapLibreMap,
  groupId: string,
  state: Record<string, boolean>,
) {
  for (const index of GROUP_INDICES.get(groupId) ?? []) {
    map.setFeatureState({ source: 'countries', id: index }, state)
  }
}

// Turns and zooms the globe to fit the main landmasses of the group's
// countries in the space between topPadding and bottomPadding (pixels), with
// sidePadding at the left and right. It goes no closer than a country of the
// same width would (focusZoom.ts), so small regions don't fill the screen:
// large regions are limited by the fit, and smaller ones by that curve.
// For mapPadding and turnRightPx, see flyToCountries.
export function flyToGroup(
  map: MapLibreMap,
  groupId: string,
  topPadding: number,
  bottomPadding: number,
  sidePadding: number,
  durationMs: number,
  mapPadding?: PaddingOptions,
  turnRightPx = 0,
) {
  const codes = countryIndicesInGroup(groupId).flatMap(
    (index) => COUNTRY_SHAPES[index].isoAlpha3 ?? [],
  )
  flyToCountries(
    map,
    codes,
    topPadding,
    bottomPadding,
    sidePadding,
    durationMs,
    mapPadding,
    turnRightPx,
  )
}

// Like flyToGroup, for any list of countries (ISO alpha-3 codes). Longitudes
// are measured from the first country (see regionBounds), so it should be the
// one the view is about. If mapPadding is given, the map's own padding (which
// moves the whole globe on the screen) changes to it during the flight, and the
// other paddings are counted from inside it. The globe is then turned to put the
// countries turnRightPx pixels right of its centre.
export function flyToCountries(
  map: MapLibreMap,
  isoAlpha3Codes: string[],
  topPadding: number,
  bottomPadding: number,
  sidePadding: number,
  durationMs: number,
  mapPadding?: PaddingOptions,
  turnRightPx = 0,
) {
  const shapes = isoAlpha3Codes.map((isoAlpha3) => ({
    isoAlpha3,
    geometry: wholeCountryGeometry(COUNTRY_SHAPES, isoAlpha3),
  }))
  // cameraForBounds fits to the map's current padding, so the new padding is
  // set while it measures, then put back for the flight to change smoothly.
  // Nothing is drawn in between.
  const oldMapPadding = { ...map.getPadding() }
  if (mapPadding !== undefined) map.setPadding(mapPadding)
  const camera = map.cameraForBounds(regionBounds(shapes), {
    padding: { top: topPadding, bottom: bottomPadding, left: sidePadding, right: sidePadding },
    maxZoom: focusZoomFor(
      null,
      regionWidthKm(shapes),
      map.getContainer().clientWidth >= WIDE_SCREEN_MIN_PX,
      regionCentre(shapes)[1],
    ),
  })
  if (mapPadding !== undefined) map.setPadding(oldMapPadding)
  // MapLibre has already warned if the countries can't fit.
  if (camera === undefined) return
  map.flyTo({
    ...camera,
    offset: [turnRightPx, 0],
    padding: mapPadding ?? oldMapPadding,
    duration: durationMs,
  })
}

// Antarctica's position in COUNTRY_SHAPES.
const ANTARCTICA_INDEX = COUNTRY_SHAPES.findIndex((shape) => shape.name === 'Antarctica')

// The map's tiles end at this latitude north and south (the Mercator limit).
const TILES_END_LATITUDE = 85.0511

// How far, in pixels, the globe's nearest point can be from a screen point
// that still counts as on the globe; only allows for rounding.
const ON_GLOBE_TOLERANCE_PX = 1

// Whether `point` is on the part of the globe south of the tiles, all of it
// Antarctica. MapLibre draws fills on over it, but queryRenderedFeatures
// finds nothing there, as it only looks inside tiles.
function isInSouthPoleCap(map: MapLibreMap, point: PointLike): boolean {
  const position = map.unproject(point)
  if (position.lat >= -TILES_END_LATITUDE) return false
  // Off the globe, unproject gives the nearest point on its edge, which can
  // be in the cap, but is drawn away from `point`.
  return Point.convert(point).dist(map.project(position)) <= ON_GLOBE_TOLERANCE_PX
}

// Returns the position in COUNTRY_SHAPES of the country a tap at `point` (screen
// pixels) picked, or null for the ocean. Shapes within the tap buffer
// (tapBufferPxFor) can count as tapped (see tapBuffer.ts for which one wins).
export function findTappedCountryIndex(map: MapLibreMap, point: PointLike): number | null {
  if (isInSouthPoleCap(map, point)) return ANTARCTICA_INDEX

  const [exact] = map.queryRenderedFeatures(point, { layers: ['country-fills'] })
  const tap = Point.convert(point)
  const bufferPx = tapBufferPxFor(map.getContainer().clientWidth)
  const nearby = map.queryRenderedFeatures(
    [
      [tap.x - bufferPx, tap.y - bufferPx],
      [tap.x + bufferPx, tap.y + bufferPx],
    ],
    { layers: ['country-fills'] },
  )

  // A shape can come back as several features, one per map tile it crosses,
  // each holding only that tile's part of the outline, so all are measured.
  function distanceToPx(index: number): number {
    let nearestPx = Infinity
    for (const feature of nearby) {
      if (Number(feature.id) !== index) continue
      const { geometry } = feature
      const polygons =
        geometry.type === 'Polygon'
          ? [geometry.coordinates]
          : geometry.type === 'MultiPolygon'
            ? geometry.coordinates
            : []
      const screenRings = polygons
        .flat()
        .map((ring) => ring.map((position) => toScreen(map, position)))
      nearestPx = Math.min(nearestPx, distanceToOutlinePx(tap, screenRings))
    }
    return nearestPx
  }

  return chooseTappedIndex(
    exact === undefined ? null : Number(exact.id),
    nearby.map((feature) => Number(feature.id)),
    VERY_SMALL_INDICES,
    bufferPx,
    distanceToPx,
  )
}

// Screen pixel position of a [longitude, latitude] position.
function toScreen(map: MapLibreMap, [longitude, latitude]: Position): ScreenPoint {
  const { x, y } = map.project([longitude, latitude])
  return { x, y }
}

// The [longitude, latitude] where a country's name is put on the map: the
// centre of its main landmass, the point flyToCountry centres on.
export function countryLabelPosition(isoAlpha3: string): [number, number] {
  return mainLandmassCentre(wholeCountryGeometry(COUNTRY_SHAPES, isoAlpha3), isoAlpha3)
}

// Turns the globe to centre the country's main landmass in the space between
// topPadding and bottomPadding (pixels), and zooms to a level set by the
// country's width and the screen width (focusZoom.ts). Used both when a
// country is tapped on the globe screen and after a flashcard location answer.
// If mapPadding is given, the map's own padding changes to it during the flight.
// That moves the whole globe, while turnRightPx turns it to put the country that
// many pixels right of its centre. A large turn would leave the country near the
// globe's edge, so use mapPadding to move it a long way.
export function flyToCountry(
  map: MapLibreMap,
  countryIndex: number,
  topPadding: number,
  bottomPadding: number,
  durationMs: number,
  mapPadding?: PaddingOptions,
  turnRightPx = 0,
) {
  const shape = COUNTRY_SHAPES[countryIndex]
  const geometry = framedGeometry(countryIndex)
  const centre = mainLandmassCentre(geometry, shape.isoAlpha3)
  map.flyTo({
    center: centre,
    zoom: focusZoomFor(
      shape.isoAlpha3,
      mainLandmassWidthKm(geometry, shape.isoAlpha3),
      map.getContainer().clientWidth >= WIDE_SCREEN_MIN_PX,
      centre[1],
    ),
    // Moves the country from the middle of the screen to the middle of the
    // space between the top padding and the bottom padding.
    // turnRightPx then moves it right of the globe's centre.
    offset: [turnRightPx, (topPadding - bottomPadding) / 2],
    padding: mapPadding ?? map.getPadding(),
    duration: durationMs,
  })
}

// For each map with hover highlighting, a function that stops it (clearing
// the highlight) or lets it come back. See stopHoverHighlight.
const hoverStoppers = new WeakMap<MapLibreMap, (stopped: boolean) => void>()

// Each map's polar imagery layer (polarCapsLayer.ts), kept so setImageryDimmed
// can dim it with the rest of the imagery.
const polarCapsLayers = new WeakMap<MapLibreMap, PolarCapsLayer>()

// Removes the hover highlight from the map and stops it appearing again.
export function stopHoverHighlight(map: MapLibreMap) {
  hoverStoppers.get(map)?.(true)
}

// Lets the hover highlight appear again after stopHoverHighlight.
export function resumeHoverHighlight(map: MapLibreMap) {
  hoverStoppers.get(map)?.(false)
}

// Creates the country map (globe zoomed out, flat map zoomed in) inside the
// container, with hover highlighting on devices that can hover and trackpad
// swipes that move the map (panOnTrackpadSwipe). The groups in
// `tintedGroupIds` are tinted in their colours (the region globe, and the
// globe screen, which starts with the tint hidden by `isTintShown`). The caller
// handles clicks and must call map.remove() when done.
export function createCountryMap(
  container: HTMLElement,
  tintedGroupIds?: string[],
  isTintShown = true,
): MapLibreMap {
  const map = new MapLibreMap({
    container,
    style: tintedGroupIds !== undefined ? styleWithGroups(tintedGroupIds, isTintShown) : MAP_STYLE,
    center: [0, 20],
    zoom: 1.5,
    // Stops every way of tilting the map (e.g. a two-finger drag on phones,
    // or right-drag on desktop), so the map is always seen from straight above.
    maxPitch: 0,
    pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
    attributionControl: false,
  })

  // The zoom limits depend on the latitude at the centre of the map, so they
  // are updated whenever the map moves. MapLibre then keeps the zoom inside them.
  function updateZoomLimits() {
    const { minZoom, maxZoom } = zoomLimitsFor(map.getCenter().lat, container.clientWidth)
    map.setMinZoom(minZoom)
    map.setMaxZoom(maxZoom)
  }
  updateZoomLimits()
  map.on('move', updateZoomLimits)

  panOnTrackpadSwipe(map)
  map.scrollZoom.setZoomRate(TRACKPAD_ZOOM_RATE)

  // The imagery beyond the tiles' reach near the poles. A custom layer can't
  // be part of the style, so it is added once the style has loaded, just above
  // the satellite imagery. MapLibre drops it if the style is ever rebuilt (as
  // it is after a lost WebGL context), so it is added again whenever the
  // style loads; it keeps its brightness across that.
  const polarCaps = new PolarCapsLayer()
  polarCapsLayers.set(map, polarCaps)
  map.on('style.load', () => {
    const layerIds = map.getLayersOrder()
    const layerAbove = layerIds[layerIds.indexOf('satellite-close-detail-imagery') + 1]
    map.addLayer(polarCaps, layerAbove)
  })

  // The Religions fill's stripes are drawn the first time MapLibre needs a
  // country's image, so maps that never show the fill never draw them. This
  // uses a resolver, not the "styleimagemissing" event: an image added from
  // that event is too late for the tile that asked for it, which is then drawn
  // without it, so countries in the first tiles loaded (zoomed out) were left
  // blank until zooming in loaded new tiles.
  map.setMissingStyleImageResolver((imageId) => {
    const isoAlpha3 = countryOfReligionPattern(imageId)
    if (isoAlpha3 === null) return
    const image = religionPatternImage(isoAlpha3)
    if (image !== null) map.addImage(imageId, image, { pixelRatio: STRIPE_PIXEL_RATIO })
  })

  // MapLibre only logs errors itself when nothing listens for them, so this
  // has to log the others. Population tiles fail wherever there is nothing to
  // draw (no file is written for those), which is expected and draws nothing.
  // Detail satellite tiles fail over open ocean the same way, where the less
  // detailed imagery shows instead, and far north and south.
  const sourcesWithMissingTiles = ['population', 'satellite-detail', 'satellite-close-detail']
  map.on('error', (event) => {
    const { sourceId } = event as { sourceId?: string }
    if (sourceId === undefined || !sourcesWithMissingTiles.includes(sourceId)) {
      console.error(event.error)
    }
  })

  if (CAN_HOVER) {
    // Kept outside React state: hover changes often and only affects the map.
    let hoveredIndex: number | null = null
    let isHoverStopped = false

    function setHovered(index: number | null) {
      if (hoveredIndex !== null) {
        map.setFeatureState({ source: 'countries', id: hoveredIndex }, { hovered: false })
      }
      if (index !== null) {
        map.setFeatureState({ source: 'countries', id: index }, { hovered: true })
      }
      hoveredIndex = index
      map.getCanvas().style.cursor = index === null ? '' : 'pointer'
    }

    // Uses the same lookup as a click, so the pointer cursor and highlight also
    // show within the tap buffer.
    map.on('mousemove', (event) => {
      if (isHoverStopped) return
      const index = findTappedCountryIndex(map, event.point)
      if (index !== hoveredIndex) setHovered(index)
    })
    map.on('mouseout', () => setHovered(null))
    hoverStoppers.set(map, (stopped) => {
      isHoverStopped = stopped
      if (stopped) setHovered(null)
    })
  }

  return map
}
