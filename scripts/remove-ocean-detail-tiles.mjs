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
// Tiles wholly beyond their zoom level's latitude in MAX_LATITUDE_BY_ZOOM are
// deleted too, land or not, as the globe never shows them.
//
// Usage: node scripts/remove-ocean-detail-tiles.mjs
import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { geoContains } from 'd3-geo'
// Shared with the globe, so the tiles cover the land the globe draws.
import { loadCountryShapes } from '../src/shared/countries.ts'

const TILES = 'public/tiles/satellite-detail'

// The zoom levels make-detail-tiles.sh cuts (DETAIL_ZOOMS there), each with
// the latitude past which its tiles are deleted.
//
// MapLibre loads a raster source's tiles at the map's zoom plus one (its zoom
// levels are for 512px tiles, and these are 256px), rounded. So a zoom level's
// tiles only show once the map is zoomed in past about one and a half levels
// below it. The globe's closest zoom (zoomLimitsFor in zoomLimits.ts) is
// lowered away from the equator by latitudeZoomOut, and with MapLibre's own
// small allowance it stops reaching that past about 70° north or south for
// zoom 7, and about 48° for zoom 8. Each keeps a couple of degrees more, for
// tiles just past the centre of the view.
const MAX_LATITUDE_BY_ZOOM = { 7: 72, 8: 50 }

// The tile column a longitude falls in, and the tile row a latitude falls in
// (Web Mercator, numbered from the top like MapLibre's tiles), at a zoom level
// with tilesPerSide tiles across.
function tileX(longitude, tilesPerSide) {
  const x = Math.floor(((longitude + 180) / 360) * tilesPerSide)
  return Math.min(Math.max(x, 0), tilesPerSide - 1)
}
function tileY(latitude, tilesPerSide) {
  const radians = (latitude * Math.PI) / 180
  const mercatorY = Math.log(Math.tan(Math.PI / 4 + radians / 2))
  const y = Math.floor(((1 - mercatorY / Math.PI) / 2) * tilesPerSide)
  // Points beyond the Mercator limit (Antarctica's far south) come out past the
  // edge rows, or infinite at the pole itself, so the clamp puts them on the edge rows.
  return Math.min(Math.max(y, 0), tilesPerSide - 1)
}

// The latitude at a tile row's top edge (y) or anywhere down the row (y + a fraction).
function rowLatitude(y, tilesPerSide) {
  const mercatorY = Math.PI * (1 - (2 * y) / tilesPerSide)
  return (Math.atan(Math.sinh(mercatorY)) * 180) / Math.PI
}

// The longitude and latitude of a tile's centre.
function tileCentre(x, y, tilesPerSide) {
  const longitude = ((x + 0.5) / tilesPerSide) * 360 - 180
  return [longitude, rowLatitude(y + 0.5, tilesPerSide)]
}

// Whether any of a tile row lies within maxLatitude of the equator. The
// equator is a row edge, so the row's edge nearer it is the nearest point.
function isRowShown(y, tilesPerSide, maxLatitude) {
  const nearestToEquator = Math.min(
    Math.abs(rowLatitude(y, tilesPerSide)),
    Math.abs(rowLatitude(y + 1, tilesPerSide)),
  )
  return nearestToEquator <= maxLatitude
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

// Tiles with land in them at a zoom level, as "x/y".
function landTilesAt(tilesPerSide) {
  const landTiles = new Set()
  for (const shape of shapes) {
    for (const [longitude, latitude] of shape.points) {
      landTiles.add(`${tileX(longitude, tilesPerSide)}/${tileY(latitude, tilesPerSide)}`)
    }
  }
  for (let x = 0; x < tilesPerSide; x++) {
    for (let y = 0; y < tilesPerSide; y++) {
      if (landTiles.has(`${x}/${y}`)) continue
      const [longitude, latitude] = tileCentre(x, y, tilesPerSide)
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
  return landTiles
}

for (const [zoom, maxLatitude] of Object.entries(MAX_LATITUDE_BY_ZOOM)) {
  const tilesPerSide = 2 ** Number(zoom)
  const landTiles = landTilesAt(tilesPerSide)

  // gdal2tiles writes each tile as <zoom>/<x>/<y>.webp.
  let kept = 0
  let deleted = 0
  const zoomFolder = join(TILES, zoom)
  for (const x of readdirSync(zoomFolder)) {
    for (const file of readdirSync(join(zoomFolder, x))) {
      const y = file.replace('.webp', '')
      if (landTiles.has(`${x}/${y}`) && isRowShown(Number(y), tilesPerSide, maxLatitude)) {
        kept++
      } else {
        rmSync(join(zoomFolder, x, file))
        deleted++
      }
    }
  }
  console.log(
    `Zoom ${zoom}: kept ${kept} tiles, deleted ${deleted} ocean or far north and south tiles.`,
  )
}
