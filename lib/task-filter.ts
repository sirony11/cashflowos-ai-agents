// Pure date filtering for open tasks — no database, so it can be tested on its own.
// All dates are YYYY-MM-DD strings in Malaysia time; comparing them as strings is exact.

export type DueFilter = {
  only_overdue?: boolean
  due_within_days?: number   // due from today up to today + N days (inclusive)
  due_from?: string          // inclusive
  due_by?: string            // inclusive
  include_overdue?: boolean  // with a due window: also count tasks already past due
  period?: string            // today | this_week | next_week | this_month
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

export function addDaysIso(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}

// Monday–Sunday week containing `today`, plus the next one.
export function weekBounds(today: string) {
  const dow = new Date(today + 'T00:00:00Z').getUTCDay() // 0 = Sunday
  const monday = addDaysIso(today, dow === 0 ? -6 : 1 - dow)
  return {
    this_week: { from: monday, to: addDaysIso(monday, 6) },
    next_week: { from: addDaysIso(monday, 7), to: addDaysIso(monday, 13) },
  }
}

// Resolve a filter to an inclusive [from, to] window (either end may be open), or an error.
export function resolveWindow(f: DueFilter, today: string): { from?: string; to?: string; error?: string } {
  if (f.due_from && !ISO.test(f.due_from)) return { error: 'due_from must be YYYY-MM-DD' }
  if (f.due_by && !ISO.test(f.due_by)) return { error: 'due_by must be YYYY-MM-DD' }
  if (f.period) {
    const w = weekBounds(today)
    if (f.period === 'today') return { from: today, to: today }
    if (f.period === 'this_week') return w.this_week
    if (f.period === 'next_week') return w.next_week
    if (f.period === 'this_month') {
      const [y, m] = today.split('-').map(Number)
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
      return { from: today.slice(0, 8) + '01', to: today.slice(0, 8) + String(last).padStart(2, '0') }
    }
    return { error: 'period must be today, this_week, next_week or this_month' }
  }
  if (f.due_within_days != null) {
    const n = Number(f.due_within_days)
    if (!Number.isInteger(n) || n < 0 || n > 366) return { error: 'due_within_days must be a whole number 0–366' }
    return { from: today, to: addDaysIso(today, n) }
  }
  return { from: f.due_from, to: f.due_by }
}

export function matchesDue(due: string, today: string, f: DueFilter, win: { from?: string; to?: string }): boolean {
  const overdue = due < today
  if (f.only_overdue) return overdue
  const hasWindow = !!(win.from || win.to)
  if (!hasWindow) return true
  if (overdue && f.include_overdue && (!win.to || due <= win.to)) return true
  // A window that starts today should not silently include past-due tasks.
  const from = !f.include_overdue && (!win.from || win.from < today) ? today : win.from
  return (!from || due >= from) && (!win.to || due <= win.to)
}
