import { describe, expect, it } from 'vitest'
import {
  POPULATION_MAX_DETAIL_ZOOM,
  POPULATION_TILES,
  SATELLITE_CLOSE_DETAIL_ZOOM,
  SATELLITE_DETAIL_TILES,
  SATELLITE_DETAIL_ZOOM,
} from './mapTiles'

// Every tile file's path, such as '/public/tiles/population/7/90/53.webp'.
// Not eager, so only the file names are listed and no tile is loaded. After
// rewriting tiles, run npx vitest --clearCache, as Vitest's cache doesn't
// notice files added or removed here.
const TILE_FILES = new Set(
  Object.keys(
    import.meta.glob([
      '/public/tiles/satellite-detail/**/*.webp',
      '/public/tiles/population/**/*.webp',
    ]),
  ),
)

// The globe hides failed requests for the detail satellite and population
// tiles, as tiles over open ocean (and empty land, for population) are left
// out by design. So a tile run that wrote nothing would go unnoticed on the
// globe; these check that tiles exist over a few big cities instead. The
// cities are all well within the closest detail zoom's latitude limit
// (MAX_LATITUDE_BY_ZOOM in scripts/remove-ocean-detail-tiles.mjs).
const CITIES = [
  { name: 'Cairo', longitude: 31.24, latitude: 30.04 },
  { name: 'Delhi', longitude: 77.21, latitude: 28.61 },
  { name: 'São Paulo', longitude: -46.63, latitude: -23.55 },
  { name: 'Mexico City', longitude: -99.13, latitude: 19.43 },
]

// The file a city's tile is served from at a zoom level (Web Mercator,
// numbered from the top like MapLibre's tiles). tilesUrl is the source's
// tile address, such as '/tiles/population/{z}/{x}/{y}.webp'.
function tileFile(tilesUrl: string, zoom: number, longitude: number, latitude: number) {
  const tilesPerSide = 2 ** zoom
  const x = Math.floor(((longitude + 180) / 360) * tilesPerSide)
  const radians = (latitude * Math.PI) / 180
  const mercatorY = Math.log(Math.tan(Math.PI / 4 + radians / 2))
  const y = Math.floor(((1 - mercatorY / Math.PI) / 2) * tilesPerSide)
  const path = tilesUrl
    .replace('{z}', String(zoom))
    .replace('{x}', String(x))
    .replace('{y}', String(y))
  return `/public${path}`
}

function zoomsFrom(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
}

describe('map tiles', () => {
  it.each(zoomsFrom(SATELLITE_DETAIL_ZOOM, SATELLITE_CLOSE_DETAIL_ZOOM))(
    'has detail satellite tiles over big cities at zoom %i',
    (zoom) => {
      for (const city of CITIES) {
        const file = tileFile(SATELLITE_DETAIL_TILES, zoom, city.longitude, city.latitude)
        expect(TILE_FILES.has(file), `${city.name}: ${file}`).toBe(true)
      }
    },
  )

  // The population source has no minzoom, so every zoom up to its last is requested.
  it.each(zoomsFrom(0, POPULATION_MAX_DETAIL_ZOOM))(
    'has population tiles over big cities at zoom %i',
    (zoom) => {
      for (const city of CITIES) {
        const file = tileFile(POPULATION_TILES, zoom, city.longitude, city.latitude)
        expect(TILE_FILES.has(file), `${city.name}: ${file}`).toBe(true)
      }
    },
  )
})
