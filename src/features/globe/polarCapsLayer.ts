import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'

// Draws the satellite imagery around both poles, which the map's tiles can't
// reach: they are Web Mercator, which stops at about 85° north and south.
// MapLibre stretches the tiles' edge pixels over the rest, and GeoJSON can't
// help either, as MapLibre moves every latitude past 85° back to that line.
//
// So this is a custom WebGL layer: each pole is a dome of triangles on the
// globe, painted with that pole's picture from scripts/make-polar-caps.mjs.
// It is drawn just above the satellite imagery (and its stretched edges) and
// below everything else. It only draws while the map is fully a globe: the
// flat map can't show the poles at all, and MapLibre hides its own polar
// fill as the globe starts turning flat.

export const POLAR_CAPS_LAYER_ID = 'polar-caps'

// How many degrees of latitude each cap covers, from the pole. The same as
// CAP_DEGREES in scripts/make-polar-caps.mjs. A little more than the tiles
// leave out (beyond about 85.05°), so the caps overlap the tiles' edge.
export const CAP_DEGREES = 5

// How finely each dome is cut into triangles: rings of latitude, and slices
// of longitude. Enough that the outer ring follows the globe's curve.
const RINGS = 10
const SLICES = 256

// The globe hides the far side by moving it past the far clipping plane, so
// only these from MapLibre's camera are needed.
const VERTEX_SHADER = `#version 300 es
uniform mat4 u_matrix;
uniform vec4 u_clipping_plane;
in vec3 a_position;
in vec2 a_texture_position;
out vec2 v_texture_position;
void main() {
  gl_Position = u_matrix * vec4(a_position, 1.0);
  // The same as MapLibre's globeComputeClippingZ: points on the far side of
  // the globe get a depth past 1, so they aren't drawn.
  float clippingZ = 1.0 - (dot(a_position, u_clipping_plane.xyz) + u_clipping_plane.w);
  gl_Position.z = clippingZ * gl_Position.w;
  v_texture_position = a_texture_position;
}`

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
uniform sampler2D u_picture;
uniform float u_brightness;
in vec2 v_texture_position;
out vec4 fragColor;
void main() {
  vec3 color = texture(u_picture, v_texture_position).rgb;
  fragColor = vec4(color * u_brightness, 1.0);
}`

// MapLibre is fully a globe once its projection transition is this close to
// 1 (the same threshold its own shaders use).
const FULL_GLOBE_TRANSITION = 0.999

// Every number of one vertex: its position on the globe (x, y, z, on a sphere
// of radius 1), then where it is in its pole's picture (u, v).
const NUMBERS_PER_VERTEX = 5

type Pole = {
  pictureUrl: string
  // The latitude at the top of the picture (v = 0); the picture runs
  // CAP_DEGREES south from there.
  pictureTopLatitude: number
  // The latitude of the cap's outer ring.
  edgeLatitude: number
}

export const POLES: Pole[] = [
  { pictureUrl: '/tiles/polar/north.webp', pictureTopLatitude: 90, edgeLatitude: 90 - CAP_DEGREES },
  {
    pictureUrl: '/tiles/polar/south.webp',
    pictureTopLatitude: -90 + CAP_DEGREES,
    edgeLatitude: -90 + CAP_DEGREES,
  },
]

// A pole's dome as vertices (NUMBERS_PER_VERTEX numbers each) and triangles
// (three vertex numbers each, counted from the dome's first vertex). Each ring
// has a vertex at both 180° west and 180° east, so the picture's left and
// right edges meet there. The innermost ring is all at the pole.
// Every triangle's corners go anticlockwise seen from outside the globe, so
// render can cull the ones facing away (see render).
export function domeOf(pole: Pole): { vertices: number[]; triangles: number[] } {
  const poleLatitude = Math.sign(pole.edgeLatitude) * 90
  const vertices: number[] = []
  for (let ring = 0; ring <= RINGS; ring++) {
    const latitude = pole.edgeLatitude + ((poleLatitude - pole.edgeLatitude) * ring) / RINGS
    const latitudeRadians = (latitude * Math.PI) / 180
    for (let slice = 0; slice <= SLICES; slice++) {
      const longitude = -180 + (360 * slice) / SLICES
      const longitudeRadians = (longitude * Math.PI) / 180
      // The same axes as MapLibre's globe (projectToSphere in its shaders).
      const x = Math.sin(longitudeRadians) * Math.cos(latitudeRadians)
      const y = Math.sin(latitudeRadians)
      const z = Math.cos(longitudeRadians) * Math.cos(latitudeRadians)
      const u = slice / SLICES
      const v = (pole.pictureTopLatitude - latitude) / CAP_DEGREES
      vertices.push(x, y, z, u, v)
    }
  }

  const triangles: number[] = []
  const verticesPerRing = SLICES + 1
  for (let ring = 0; ring < RINGS; ring++) {
    for (let slice = 0; slice < SLICES; slice++) {
      const outer = ring * verticesPerRing + slice
      const inner = outer + verticesPerRing
      // Going east along a ring, the pole is on the left in the north and on
      // the right in the south, so the south's corners go the other way round.
      if (pole.edgeLatitude > 0) {
        triangles.push(outer, outer + 1, inner, outer + 1, inner + 1, inner)
      } else {
        triangles.push(outer, inner, outer + 1, outer + 1, inner, inner + 1)
      }
    }
  }
  return { vertices, triangles }
}

// What onAdd sets up for drawing, kept until onRemove.
type GlResources = {
  program: WebGLProgram
  vertexArray: WebGLVertexArrayObject
  vertexBuffer: WebGLBuffer
  triangleBuffer: WebGLBuffer
  matrixLocation: WebGLUniformLocation | null
  clippingPlaneLocation: WebGLUniformLocation | null
  brightnessLocation: WebGLUniformLocation | null
  pictureLocation: WebGLUniformLocation | null
  // One per pole, in POLES order; null until its picture has loaded.
  textures: (WebGLTexture | null)[]
  // How many triangle vertex numbers each pole's dome has.
  numbersPerDome: number
}

export class PolarCapsLayer implements CustomLayerInterface {
  id = POLAR_CAPS_LAYER_ID
  type = 'custom' as const
  renderingMode = '2d' as const

  private map: MapLibreMap | null = null
  private gl: WebGL2RenderingContext | null = null
  private resources: GlResources | null = null
  // Like the satellite layers' raster-brightness-max (setImageryDimmed in countryMap.ts).
  private brightness = 1

  setBrightness(brightness: number) {
    this.brightness = brightness
    this.map?.triggerRepaint()
  }

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map
    this.gl = gl

    const program = linkProgram(gl)
    const domes = POLES.map(domeOf)
    const verticesPerDome = domes[0].vertices.length / NUMBERS_PER_VERTEX
    // Both domes go in one buffer, so the second dome's triangles are moved
    // along by the first dome's vertices.
    const vertices = domes.flatMap((dome) => dome.vertices)
    const triangles = domes.flatMap((dome, index) =>
      dome.triangles.map((vertex) => vertex + index * verticesPerDome),
    )

    const vertexArray = gl.createVertexArray()
    gl.bindVertexArray(vertexArray)
    const vertexBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
    const triangleBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangleBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW)

    const stride = NUMBERS_PER_VERTEX * Float32Array.BYTES_PER_ELEMENT
    const positionLocation = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(positionLocation)
    gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, stride, 0)
    const texturePositionLocation = gl.getAttribLocation(program, 'a_texture_position')
    gl.enableVertexAttribArray(texturePositionLocation)
    gl.vertexAttribPointer(
      texturePositionLocation,
      2,
      gl.FLOAT,
      false,
      stride,
      3 * Float32Array.BYTES_PER_ELEMENT,
    )
    gl.bindVertexArray(null)

    const resources: GlResources = {
      program,
      vertexArray,
      vertexBuffer,
      triangleBuffer,
      matrixLocation: gl.getUniformLocation(program, 'u_matrix'),
      clippingPlaneLocation: gl.getUniformLocation(program, 'u_clipping_plane'),
      brightnessLocation: gl.getUniformLocation(program, 'u_brightness'),
      pictureLocation: gl.getUniformLocation(program, 'u_picture'),
      textures: POLES.map(() => null),
      numbersPerDome: domes[0].triangles.length,
    }
    this.resources = resources

    POLES.forEach((pole, index) => {
      const picture = new Image()
      picture.onload = () => {
        // The layer may have been removed (or added again) while loading.
        if (this.resources !== resources) return
        resources.textures[index] = createTexture(gl, picture)
        map.triggerRepaint()
      }
      picture.onerror = () => console.error(`Couldn't load ${pole.pictureUrl}`)
      picture.src = pole.pictureUrl
    })
  }

  onRemove() {
    const { gl, resources } = this
    if (gl !== null && resources !== null) {
      gl.deleteProgram(resources.program)
      gl.deleteVertexArray(resources.vertexArray)
      gl.deleteBuffer(resources.vertexBuffer)
      gl.deleteBuffer(resources.triangleBuffer)
      for (const texture of resources.textures) {
        if (texture !== null) gl.deleteTexture(texture)
      }
    }
    this.map = null
    this.gl = null
    this.resources = null
  }

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
    const resources = this.resources
    if (resources === null) return
    const projection = options.defaultProjectionData
    if (projection.projectionTransition < FULL_GLOBE_TRANSITION) return

    gl.useProgram(resources.program)
    gl.bindVertexArray(resources.vertexArray)
    gl.uniformMatrix4fv(resources.matrixLocation, false, projection.mainMatrix)
    gl.uniform4fv(resources.clippingPlaneLocation, projection.clippingPlane)
    gl.uniform1f(resources.brightnessLocation, this.brightness)
    gl.uniform1i(resources.pictureLocation, 0)
    // Drawn in layer order over the imagery, so the depth buffer isn't needed;
    // the far side is clipped by the shader's depth instead.
    gl.disable(gl.DEPTH_TEST)
    // Some phone GPUs don't clip by that depth, so the far side is also
    // hidden by culling triangles that face away, as MapLibre does for its
    // own tiles. On a sphere, the triangles facing away are exactly those past
    // the horizon.
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    gl.frontFace(gl.CCW)
    gl.activeTexture(gl.TEXTURE0)

    resources.textures.forEach((texture, index) => {
      if (texture === null) return
      gl.bindTexture(gl.TEXTURE_2D, texture)
      const offsetBytes = index * resources.numbersPerDome * Uint16Array.BYTES_PER_ELEMENT
      gl.drawElements(gl.TRIANGLES, resources.numbersPerDome, gl.UNSIGNED_SHORT, offsetBytes)
    })
    gl.bindVertexArray(null)
  }
}

function compileShader(gl: WebGL2RenderingContext, type: GLenum, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (shader === null) throw new Error('Could not create a polar caps shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Polar caps shader failed: ${gl.getShaderInfoLog(shader)}`)
  }
  return shader
}

function linkProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram()
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  // Once linked, the program keeps what it needs from the shaders.
  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Polar caps program failed: ${gl.getProgramInfoLog(program)}`)
  }
  return program
}

function createTexture(gl: WebGL2RenderingContext, picture: HTMLImageElement): WebGLTexture {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  // Smaller copies for when the cap is small on screen (zoomed out, or near
  // the pole, where the whole picture's width squeezes into a point).
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // Repeated left to right, so 180° west and 180° east blend into each other
  // with no seam; not top to bottom, where the picture ends.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}
