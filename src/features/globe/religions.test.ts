import { describe, expect, it } from 'vitest'
import { countryFacts } from '../../shared/countryFacts'
import {
  countryOfReligionPattern,
  religionPatternId,
  religionPatternImage,
  religionStripes,
  rgbOf,
} from './religions'

describe('religionStripes', () => {
  // The group of a country's first stripe.
  function largestGroup(isoAlpha3: string) {
    return religionStripes(isoAlpha3)![0].group
  }

  it("starts with a country's largest group", () => {
    expect(largestGroup('IND')).toBe('hindus')
    expect(largestGroup('ISR')).toBe('jews')
    expect(largestGroup('CZE')).toBe('unaffiliated')
    // Taiwan's folk religions count as other religions.
    expect(largestGroup('TWN')).toBe('otherReligions')
  })

  it('starts with the largest group when none has half', () => {
    expect(largestGroup('GBR')).toBe('christians')
    expect(largestGroup('KOR')).toBe('unaffiliated')
  })

  it('covers every country but the few Pew leaves out', () => {
    const missing = Object.keys(countryFacts).filter((code) => religionStripes(code) === null)
    expect(missing).toHaveLength(12)
  })

  it('stripes the two largest groups, split by their shares between themselves', () => {
    const stripes = religionStripes('NGA')!
    expect(stripes.map((stripe) => stripe.group)).toEqual(['muslims', 'christians'])
    expect(stripes[0].width).toBeCloseTo(56.1 / (56.1 + 43.4))
    expect(stripes[1].width).toBeCloseTo(43.4 / (56.1 + 43.4))
  })

  it('stripes every group with at least 5% of the people, largest first', () => {
    const stripes = religionStripes('SGP')!
    expect(stripes.map((stripe) => stripe.group)).toEqual([
      'buddhists',
      'unaffiliated',
      'christians',
      'muslims',
      'otherReligions',
      'hindus',
    ])
    expect(stripes[5].width).toBeCloseTo(5.3 / (30.8 + 19.9 + 18.8 + 16.1 + 9.1 + 5.3))
  })

  it('stripes a group with exactly 5% of the people', () => {
    // Equatorial Guinea's unaffiliated are 5%.
    expect(religionStripes('GNQ')!.map((stripe) => stripe.group)).toContain('unaffiliated')
  })

  it('is flat when every other group is small', () => {
    expect(religionStripes('IRN')).toEqual([{ group: 'muslims', width: 1 }])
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
    const width = religionStripes('IND')![0].width
    expect(hinduPixels / (image.width * image.height)).toBeCloseTo(width, 1)
  })

  it('gives each of several stripes its colour', () => {
    // Singapore: Buddhists, the unaffiliated, Christians, Muslims, other
    // religions, and Hindus.
    const image = religionPatternImage('SGP')!
    const colours = new Set<string>()
    for (let x = 0; x < image.width; x++) colours.add(pixelAt(image, x, 0).join())
    expect(colours.size).toBe(6)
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
