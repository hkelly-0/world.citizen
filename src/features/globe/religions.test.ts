import { describe, expect, it } from 'vitest'
import { countryFacts } from '../../shared/countryFacts'
import {
  countryOfReligionPattern,
  largestReligion,
  religionPatternId,
  religionPatternImage,
  religionStripes,
  rgbOf,
} from './religions'

describe('largestReligion', () => {
  it("gives a country's largest group", () => {
    expect(largestReligion('IND')).toBe('hindus')
    expect(largestReligion('ISR')).toBe('jews')
    expect(largestReligion('CZE')).toBe('unaffiliated')
    // Taiwan's folk religions count as other religions.
    expect(largestReligion('TWN')).toBe('otherReligions')
  })

  it('gives the largest group when none has half', () => {
    expect(largestReligion('GBR')).toBe('christians')
    expect(largestReligion('KOR')).toBe('unaffiliated')
  })

  it('gives null for a country Pew leaves out', () => {
    expect(largestReligion('VAT')).toBeNull()
  })

  it('covers every country but the few Pew leaves out', () => {
    const missing = Object.keys(countryFacts).filter((code) => largestReligion(code) === null)
    expect(missing).toHaveLength(12)
  })
})

describe('religionStripes', () => {
  it('stripes the two largest groups, split by their shares between themselves', () => {
    const stripes = religionStripes('NGA')
    expect(stripes?.largest).toBe('muslims')
    expect(stripes?.second).toBe('christians')
    expect(stripes?.largestWidth).toBeCloseTo(56.1 / (56.1 + 43.4))
  })

  it('stripes a second group with at least a tenth of the people', () => {
    expect(religionStripes('IND')?.second).toBe('muslims')
  })

  it('is flat when the second group is small', () => {
    expect(religionStripes('IRN')).toEqual({ largest: 'muslims', second: null, largestWidth: 1 })
  })

  it('gives null for a country Pew leaves out', () => {
    expect(religionStripes('VAT')).toBeNull()
  })
})

describe('religionPatternId', () => {
  it('turns back into its country', () => {
    expect(countryOfReligionPattern(religionPatternId('NGA'))).toBe('NGA')
  })

  it("ignores other images' names", () => {
    expect(countryOfReligionPattern('something-else')).toBeNull()
  })
})

describe('religionPatternImage', () => {
  // The pixel at (x, y) as [red, green, blue, alpha].
  function pixelAt(image: { width: number; data: Uint8Array }, x: number, y: number) {
    const index = (y * image.width + x) * 4
    return Array.from(image.data.slice(index, index + 4))
  }

  it('is a square tile of opaque pixels', () => {
    const image = religionPatternImage('NGA')!
    expect(image.width).toBe(image.height)
    expect(image.data).toHaveLength(image.width * image.height * 4)
    for (let index = 3; index < image.data.length; index += 4) {
      expect(image.data[index]).toBe(255)
    }
  })

  it('gives each colour a share of the pixels close to its stripe width', () => {
    const image = religionPatternImage('IND')!
    const hinduColour = Array.from(image.data.slice(0, 3))
    let hinduPixels = 0
    for (let index = 0; index < image.data.length; index += 4) {
      if (image.data[index] === hinduColour[0] && image.data[index + 1] === hinduColour[1]) {
        hinduPixels++
      }
    }
    const width = religionStripes('IND')!.largestWidth
    expect(hinduPixels / (image.width * image.height)).toBeCloseTo(width, 1)
  })

  it('lines up with the next tile, so the stripes run on across tiles', () => {
    const image = religionPatternImage('NGA')!
    const side = image.width
    // One step down-left along a stripe, wrapping around the tile's edge.
    for (let y = 0; y < side; y++) {
      expect(pixelAt(image, 0, y)).toEqual(pixelAt(image, side - 1, (y + 1) % side))
    }
  })

  it('is one colour when flat', () => {
    const image = religionPatternImage('IRN')!
    const firstPixel = pixelAt(image, 0, 0)
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        expect(pixelAt(image, x, y)).toEqual(firstPixel)
      }
    }
  })

  it('gives null for a country Pew leaves out', () => {
    expect(religionPatternImage('VAT')).toBeNull()
  })
})

describe('rgbOf', () => {
  it('converts hsl colours', () => {
    expect(rgbOf('hsl(0, 100%, 50%)')).toEqual([255, 0, 0])
    expect(rgbOf('hsl(120, 100%, 25%)')).toEqual([0, 128, 0])
    expect(rgbOf('hsl(0, 0%, 70%)')).toEqual([179, 179, 179])
  })

  it('throws on other colour formats', () => {
    expect(() => rgbOf('#ff0000')).toThrow()
  })
})
