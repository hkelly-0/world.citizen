import { afterEach, describe, expect, it, vi } from 'vitest'
import { todayString } from './dates'

describe('todayString', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts the hours after midnight as the previous day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 1, 2, 59))
    expect(todayString()).toBe('2025-12-31')
  })

  it('starts the new day at 3am', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 1, 3, 0))
    expect(todayString()).toBe('2026-01-01')
  })
})
