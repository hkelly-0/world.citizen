// Cuts the satellite imagery around each pole into one picture per pole,
// saved as public/tiles/polar/north.webp and south.webp. Run once from the
// project root; the generated pictures are bundled with the app.
//
// The map's tiles (scripts/make-background-tiles.sh) stop at about 85° north
// and south, where Web Mercator ends, so the globe draws the rest of each pole
// itself from these pictures (polarCapsLayer.ts).
//
// Each picture is a plain strip of latitude and longitude, like the source
// image: left to right from 180° west to 180° east, and top to bottom from the
// latitude nearer the North Pole (90°N for north.webp, 85°S for south.webp).
// It covers CAP_DEGREES of latitude, a little more than the tiles leave out,
// so the caps overlap the tiles' edge and no gap shows between them.
//
// Needs the same public-domain source image as make-background-tiles.sh,
// saved in the folder given as the first argument:
//   blue-marble.jpg   NASA Blue Marble Next Generation, June 2004, 21600x10800
//     https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/june/world.topo.bathy.200406.3x21600x10800.jpg
//
// Usage: node scripts/make-polar-caps.mjs <source-folder>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const OUTPUT = 'public/tiles/polar'
// The same as CAP_DEGREES in polarCapsLayer.ts.
const CAP_DEGREES = 5
// The source image's whole width (360°) and height (180°) in pixels.
const SOURCE_WIDTH = 21600
const SOURCE_HEIGHT = 10800
// The source has about 1750 pixels around the 85° line and 300 pixels across
// the strip, so these keep nearly all of its detail there.
const PICTURE_WIDTH = 2048
const PICTURE_HEIGHT = 256
const WEBP_QUALITY = 80
// Near the North Pole, the source's columns just west of 180° get brighter
// towards its right edge, up to about 150 source columns (about 15 picture
// columns) from it, and its first few columns are a little bright too. On the
// globe that shows as a faint white line from the pole along 180°. So these
// picture columns either side of 180° are repainted as a blend between the
// good columns next to them. The south's edges are already flat, so the blend
// barely changes them.
const SEAM_COLUMNS_WEST = 16
const SEAM_COLUMNS_EAST = 1

const sources = process.argv[2]
if (sources === undefined) {
  console.error('Usage: node scripts/make-polar-caps.mjs <source-folder>')
  process.exit(1)
}

// Repaints the picture's SEAM_COLUMNS_WEST last and SEAM_COLUMNS_EAST first
// columns (see SEAM_COLUMNS_WEST), row by row, as an even blend from the
// last good column west of 180° to the first good column east of it.
function mendSeam(context) {
  const picture = context.getImageData(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT)
  const pixels = picture.data
  const lastGoodWest = PICTURE_WIDTH - 1 - SEAM_COLUMNS_WEST
  const firstGoodEast = SEAM_COLUMNS_EAST
  const seamColumns = SEAM_COLUMNS_WEST + SEAM_COLUMNS_EAST
  for (let row = 0; row < PICTURE_HEIGHT; row++) {
    const westStart = (row * PICTURE_WIDTH + lastGoodWest) * 4
    const eastStart = (row * PICTURE_WIDTH + firstGoodEast) * 4
    for (let step = 1; step <= seamColumns; step++) {
      // Counted east from the last good column, wrapping round at 180°.
      const column = (lastGoodWest + step) % PICTURE_WIDTH
      const eastShare = step / (seamColumns + 1)
      const start = (row * PICTURE_WIDTH + column) * 4
      // Red, green, and blue; the picture has no transparency.
      for (let channel = 0; channel < 3; channel++) {
        pixels[start + channel] = Math.round(
          pixels[westStart + channel] * (1 - eastShare) + pixels[eastStart + channel] * eastShare,
        )
      }
    }
  }
  context.putImageData(picture, 0, 0)
}

const image = await loadImage(join(sources, 'blue-marble.jpg'))
if (image.width !== SOURCE_WIDTH || image.height !== SOURCE_HEIGHT) {
  throw new Error(
    `Expected a ${SOURCE_WIDTH}x${SOURCE_HEIGHT} image, got ${image.width}x${image.height}`,
  )
}

// The source's rows run from 90°N at the top to 90°S at the bottom.
const stripHeight = (CAP_DEGREES / 180) * SOURCE_HEIGHT
const strips = [
  { name: 'north', top: 0 },
  { name: 'south', top: SOURCE_HEIGHT - stripHeight },
]

mkdirSync(OUTPUT, { recursive: true })
for (const strip of strips) {
  const canvas = createCanvas(PICTURE_WIDTH, PICTURE_HEIGHT)
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    image,
    0,
    strip.top,
    SOURCE_WIDTH,
    stripHeight,
    0,
    0,
    PICTURE_WIDTH,
    PICTURE_HEIGHT,
  )
  mendSeam(context)
  const path = join(OUTPUT, `${strip.name}.webp`)
  writeFileSync(path, await canvas.encode('webp', WEBP_QUALITY))
  console.log(`Wrote ${path}`)
}
