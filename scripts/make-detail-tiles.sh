#!/bin/sh
# Cuts the sharper satellite imagery into map tiles under
# public/tiles/satellite-detail/, at the two zoom levels past
# public/tiles/satellite/ (scripts/make-background-tiles.sh). The globe draws
# them over those tiles. Only tiles with land, and not far north or south, are
# kept (scripts/remove-ocean-detail-tiles.mjs); the open ocean has nothing more
# to show, and the globe never zooms in far enough near the poles. Run once from the project root; the generated tiles are bundled with
# the app.
#
# Needs GDAL (brew install gdal), Node, and the public-domain source panels of
# NASA Blue Marble Next Generation at 500 m, 21600x21600 each, saved in the
# folder given as the first argument. Columns A to D run west to east from
# 180°W, 90° of longitude each; row 1 is north of the equator, row 2 south.
#   https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/june/world.topo.bathy.200406.3x21600x21600.A1.jpg
#   (and .B1, .C1, .D1, .A2, .B2, .C2, .D2 in the same folder)
#
# Usage: scripts/make-detail-tiles.sh <source-folder>
set -e

SOURCES="$1"
if [ -z "$SOURCES" ]; then
  echo "Usage: scripts/make-detail-tiles.sh <source-folder>"
  exit 1
fi

# The two zoom levels past the background tiles' last. The same as
# SATELLITE_DETAIL_ZOOM and SATELLITE_CLOSE_DETAIL_ZOOM in countryMap.ts, and
# MAX_LATITUDE_BY_ZOOM's keys in remove-ocean-detail-tiles.mjs.
DETAIL_ZOOMS="7 8"
WEBP_QUALITY=80
OUTPUT=public/tiles/satellite-detail

# Describes one panel's corner coordinates in latitude/longitude (EPSG:4326),
# as the JPEGs have none. Arguments: panel file, west, north, east, south.
describe_panel() {
  gdal_translate -q -of VRT -a_srs EPSG:4326 -a_ullr "$2" "$3" "$4" "$5" \
    "$SOURCES/$1" "$SOURCES/$1.vrt"
}
describe_panel world.topo.bathy.200406.3x21600x21600.A1.jpg -180 90 -90 0
describe_panel world.topo.bathy.200406.3x21600x21600.B1.jpg -90 90 0 0
describe_panel world.topo.bathy.200406.3x21600x21600.C1.jpg 0 90 90 0
describe_panel world.topo.bathy.200406.3x21600x21600.D1.jpg 90 90 180 0
describe_panel world.topo.bathy.200406.3x21600x21600.A2.jpg -180 0 -90 -90
describe_panel world.topo.bathy.200406.3x21600x21600.B2.jpg -90 0 0 -90
describe_panel world.topo.bathy.200406.3x21600x21600.C2.jpg 0 0 90 -90
describe_panel world.topo.bathy.200406.3x21600x21600.D2.jpg 90 0 180 -90

# Joins the eight panels into one world image. They are named one by one, as a
# wildcard would also pick up other panels left in the folder (another month's).
PANEL="$SOURCES/world.topo.bathy.200406.3x21600x21600"
gdalbuildvrt -q "$SOURCES/blue-marble-500m.vrt" \
  "$PANEL.A1.jpg.vrt" "$PANEL.B1.jpg.vrt" "$PANEL.C1.jpg.vrt" "$PANEL.D1.jpg.vrt" \
  "$PANEL.A2.jpg.vrt" "$PANEL.B2.jpg.vrt" "$PANEL.C2.jpg.vrt" "$PANEL.D2.jpg.vrt"

rm -rf "$OUTPUT"
mkdir -p "$OUTPUT"
# --xyz: tile numbering MapLibre expects. -p mercator: reproject to the map's projection.
# -w none: don't generate example web pages.
# Each zoom level is cut on its own straight from the source, as cutting both
# at once makes the outer one by shrinking the closer one's WebP tiles.
for ZOOM in $DETAIL_ZOOMS; do
  gdal2tiles --xyz -p mercator -z "$ZOOM" -w none -r average \
    --tiledriver=WEBP --webp-quality="$WEBP_QUALITY" --processes=8 \
    "$SOURCES/blue-marble-500m.vrt" "$OUTPUT"
done

node scripts/remove-ocean-detail-tiles.mjs
