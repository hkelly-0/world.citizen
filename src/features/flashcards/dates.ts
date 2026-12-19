// Dates are stored as "YYYY-MM-DD" strings in the user's local time zone.
// Strings in this format also sort in date order, so they can be compared with
// < and >.

// A new day starts at this local hour rather than at midnight, so a late-night
// session still counts as the same day.
export const DAY_START_HOUR = 3

export function todayString(): string {
  const now = new Date()
  // Before DAY_START_HOUR it is still the previous day. Built from the local
  // date (not by subtracting hours) so daylight-saving changes can't shift it.
  const daysBack = now.getHours() < DAY_START_HOUR ? 1 : 0
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack)
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${today.getFullYear()}-${month}-${day}`
}

export function addDays(date: string, days: number): string {
  // Calculated in UTC so daylight-saving changes can't shift the date.
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}
