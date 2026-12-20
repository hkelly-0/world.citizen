// Deletes the detail satellite tiles that show only ocean, so they aren't
// bundled with the app. Run by scripts/make-detail-tiles.sh after it cuts the
// tiles; the globe shows the less detailed satellite tiles where these are
// missing, which is enough for open ocean.
//
// A tile is kept if any land touches it: a point of a country or territory
// outline lies inside it, or its centre is on land (for tiles well inside a
// continent, which no outline reaches). The outlines are the globe's own, so
// tiny islands missing from the 1:50m borders get no detail tiles.
//
// Usage: node scripts/remove-ocean-detail-tiles.mjs
import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { geoContains } from 'd3-geo'
// Shared with the globe, so the tiles cover the land the globe draws.
import { loadCountryShapes } from '../src/shared/countries.ts'

const TILES = 'public/tiles/satellite-detail'
// The zoom level make-detail-tiles.sh cuts (DETAIL_ZOOM there), and the only one.
const DETAIL_ZOOM = 7
const TILES_PER_SIDE = 2 ** DETAIL_ZOOM

// The tile column a longitude falls in, and the tile row a latitude falls in
// (Web Mercator, numbered from the top like MapLibre's tiles).
function tileX(longitude) {
  const x = Math.floor(((longitude + 180) / 360) * TILES_PER_SIDE)
  return Math.min(Math.max(x, 0), TILES_PER_SIDE - 1)
}
function tileY(latitude) {
  const radians = (latitude * Math.PI) / 180
  const mercatorY = Math.log(Math.tan(Math.PI / 4 + radians / 2))
  const y = Math.floor(((1 - mercatorY / Math.PI) / 2) * TILES_PER_SIDE)
  // Points beyond the Mercator limit (Antarctica's far south) go to the edge rows.
  if (Number.isNaN(y)) return latitude > 0 ? 0 : TILES_PER_SIDE - 1
  return Math.min(Math.max(y, 0), TILES_PER_SIDE - 1)
}

// The longitude and latitude of a tile's centre.
function tileCentre(x, y) {
  const longitude = ((x + 0.5) / TILES_PER_SIDE) * 360 - 180
  const mercatorY = Math.PI * (1 - (2 * (y + 0.5)) / TILES_PER_SIDE)
  const latitude = (Math.atan(Math.sinh(mercatorY)) * 180) / Math.PI
  return [longitude, latitude]
}

// Every [longitude, latitude] point of a Polygon or MultiPolygon.
function pointsOf(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polygons.flat(2)
}

const shapes = loadCountryShapes().map((shape) => {
  const points = pointsOf(shape.geometry)
  const longitudes = points.map((point) => point[0])
  const latitudes = points.map((point) => point[1])
  return {
    geometry: shape.geometry,
    points,
    // A plain longitude/latitude box, to skip most shapes before geoContains.
    // Natural Earth splits shapes at 180°, so no box wraps around.
    west: Math.min(...longitudes),
    east: Math.max(...longitudes),
    south: Math.min(...latitudes),
    north: Math.max(...latitudes),
  }
})

// Tiles with land in them, as "x/y".
const landTiles = new Set()
for (const shape of shapes) {
  for (const [longitude, latitude] of shape.points) {
    landTiles.add(`${tileX(longitude)}/${tileY(latitude)}`)
  }
}
for (let x = 0; x < TILES_PER_SIDE; x++) {
  for (let y = 0; y < TILES_PER_SIDE; y++) {
    if (landTiles.has(`${x}/${y}`)) continue
    const [longitude, latitude] = tileCentre(x, y)
    const isOnLand = shapes.some(
      (shape) =>
        longitude >= shape.west &&
        longitude <= shape.east &&
        latitude >= shape.south &&
        latitude <= shape.north &&
        geoContains(shape.geometry, [longitude, latitude]),
    )
    if (isOnLand) landTiles.add(`${x}/${y}`)
  }
}

// gdal2tiles writes each tile as <zoom>/<x>/<y>.webp.
let kept = 0
let deleted = 0
const zoomFolder = join(TILES, String(DETAIL_ZOOM))
for (const x of readdirSync(zoomFolder)) {
  for (const file of readdirSync(join(zoomFolder, x))) {
    const y = file.replace('.webp', '')
    if (landTiles.has(`${x}/${y}`)) {
      kept++
    } else {
      rmSync(join(zoomFolder, x, file))
      deleted++
    }
  }
}
console.log(`Kept ${kept} land tiles, deleted ${deleted} ocean tiles.`)
