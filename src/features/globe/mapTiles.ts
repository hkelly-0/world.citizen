// Where the globe's raster tiles are served from, and the zoom levels each set
// has. Kept apart from countryMap.ts so tests can check the tile files exist
// (mapTiles.test.ts) without loading the map.

// NASA Blue Marble satellite imagery, cut into tiles by
// scripts/make-background-tiles.sh.
export const SATELLITE_TILES = '/tiles/satellite/{z}/{x}/{y}.webp'

// The 21600px source image has no extra detail past this zoom level, so
// MapLibre enlarges these tiles instead when zooming further in. Over land,
// the detail tiles below take over from the next zoom level.
export const SATELLITE_MAX_DETAIL_ZOOM = 6

// Sharper Blue Marble imagery (the 500 m panels), drawn over the tiles above,
// cut by scripts/make-detail-tiles.sh at these two zoom levels. Only tiles
// with land are written, so open ocean keeps the tiles above (enlarged), and
// those requests fail by design. Tiles far north and south aren't written
// either, as the closest zoom there (zoomLimits.ts) never loads that zoom
// level; the closer zoom level stops nearer the equator.
//
// Each zoom level is its own source, the closer one drawn over the other, so
// where a closer tile is missing the other zoom level's tile shows, enlarged.
// One source with both zoom levels would show nothing there unless MapLibre
// happened to have loaded the tile one level out first.
export const SATELLITE_DETAIL_TILES = '/tiles/satellite-detail/{z}/{x}/{y}.webp'
export const SATELLITE_DETAIL_ZOOM = 7
export const SATELLITE_CLOSE_DETAIL_ZOOM = 8

// Population drawn as points of light (the globe screen's Population
// setting), cut into tiles by scripts/make-population-lights.py. Oceans and
// empty land have no tile files, as there is nothing to draw there.
export const POPULATION_TILES = '/tiles/population/{z}/{x}/{y}.webp'
// As far as the globe zooms in (MAX_ZOOM_AT_EQUATOR in zoomLimits.ts).
export const POPULATION_MAX_DETAIL_ZOOM = 7
