import { describe, expect, it } from 'vitest'
import { countryFacts } from '../../shared/countryFacts'
import { largestReligion } from './religions'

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
