import { describe, expect, it } from 'vitest'
import { CAP_DEGREES, domeOf, POLES } from './polarCapsLayer'

// Every polar picture's path, such as '/public/tiles/polar/north.webp'. Not
// eager, so only the file names are listed and no picture is loaded.
const PICTURE_FILES = new Set(Object.keys(import.meta.glob('/public/tiles/polar/*.webp')))

// Each vertex's numbers as { x, y, z, u, v }.
function verticesOf(dome: { vertices: number[] }) {
  const vertices = []
  for (let i = 0; i < dome.vertices.length; i += 5) {
    const [x, y, z, u, v] = dome.vertices.slice(i, i + 5)
    vertices.push({ x, y, z, u, v })
  }
  return vertices
}

function latitudeOf(vertex: { y: number }) {
  return (Math.asin(vertex.y) * 180) / Math.PI
}

describe('polar caps', () => {
  it.each(POLES)('has a picture for $pictureUrl', (pole) => {
    expect(PICTURE_FILES).toContain(`/public${pole.pictureUrl}`)
  })

  it.each(POLES)('reaches from its edge to the pole on the globe ($pictureUrl)', (pole) => {
    const vertices = verticesOf(domeOf(pole))
    const latitudes = vertices.map(latitudeOf)
    const nearestEquator = Math.min(...latitudes.map(Math.abs))
    expect(nearestEquator).toBeCloseTo(90 - CAP_DEGREES)
    expect(Math.max(...latitudes.map(Math.abs))).toBeCloseTo(90)
    // Every vertex is on the globe, and in its own hemisphere.
    for (const vertex of vertices) {
      expect(Math.hypot(vertex.x, vertex.y, vertex.z)).toBeCloseTo(1)
      expect(Math.sign(vertex.y)).toBe(Math.sign(pole.edgeLatitude))
    }
  })

  it.each(POLES)('lays its picture top to bottom by latitude ($pictureUrl)', (pole) => {
    for (const vertex of verticesOf(domeOf(pole))) {
      // The picture's top (v = 0) is its northern edge.
      const expectedV = (pole.pictureTopLatitude - latitudeOf(vertex)) / CAP_DEGREES
      expect(vertex.v).toBeCloseTo(expectedV)
      expect(vertex.v).toBeGreaterThanOrEqual(-1e-9)
      expect(vertex.v).toBeLessThanOrEqual(1 + 1e-9)
      expect(vertex.u).toBeGreaterThanOrEqual(0)
      expect(vertex.u).toBeLessThanOrEqual(1)
    }
  })

  it.each(POLES)('has every triangle facing out of the globe ($pictureUrl)', (pole) => {
    const dome = domeOf(pole)
    const vertices = verticesOf(dome)
    let facingOut = 0
    for (let i = 0; i < dome.triangles.length; i += 3) {
      const [a, b, c] = dome.triangles.slice(i, i + 3).map((index) => vertices[index])
      // The normal of corners going anticlockwise, by the right-hand rule.
      const ab = [b.x - a.x, b.y - a.y, b.z - a.z]
      const ac = [c.x - a.x, c.y - a.y, c.z - a.z]
      const normal = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
      ]
      // The innermost ring is all at the pole, so half its triangles have no area.
      if (Math.hypot(...normal) < 1e-12) continue
      const outward = normal[0] * a.x + normal[1] * a.y + normal[2] * a.z
      expect(outward).toBeGreaterThan(0)
      facingOut++
    }
    expect(facingOut).toBeGreaterThan(0)
  })

  it('places longitudes on the same axes as MapLibre', () => {
    // 90°E on the equator side of the north cap's edge points along +x, and
    // 0° along +z (projectToSphere in MapLibre's shaders).
    const vertices = verticesOf(domeOf(POLES[0]))
    const edge = vertices.filter(
      (vertex) => Math.abs(latitudeOf(vertex) - (90 - CAP_DEGREES)) < 1e-9,
    )
    const at90East = edge.find((vertex) => Math.abs(vertex.u - 0.75) < 1e-9)
    const atZero = edge.find((vertex) => Math.abs(vertex.u - 0.5) < 1e-9)
    expect(at90East?.x).toBeGreaterThan(0)
    expect(at90East?.z).toBeCloseTo(0)
    expect(atZero?.z).toBeGreaterThan(0)
    expect(atZero?.x).toBeCloseTo(0)
  })
})
