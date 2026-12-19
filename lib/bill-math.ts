// 555 bill maths. Everything is in integer cents so the shares always add up to the bill exactly.
export const toCents = (s: string): number | null => {
  const t = (s ?? '').replace(/rm|,|\s/gi, '')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null
  return Math.round(parseFloat(t) * 100)
}
export const rm = (c: number) => 'RM ' + (c / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// total split into n parts that sum to total (the leftover cents go to the first people)
export function splitCents(total: number, n: number): number[] {
  if (n <= 0) return []
  const base = Math.floor(total / n), extra = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0))
}

// People are indexes 0..n-1. Food is shared by all n. Each extra (e.g. whisky) is shared by its own people only.
export function computeShares(foodCents: number, n: number, extras: { cents: number; who: number[] }[]) {
  const food = splitCents(foodCents, n)
  const byExtra = extras.map(e => {
    const who = [...new Set(e.who)].filter(i => i >= 0 && i < n).sort((a, b) => a - b)
    const parts = splitCents(e.cents, who.length), row = Array(n).fill(0) as number[]
    who.forEach((p, k) => { row[p] = parts[k] })
    return row
  })
  const extra = Array.from({ length: n }, (_, i) => byExtra.reduce((s, r) => s + r[i], 0))
  const total = food.map((f, i) => f + extra[i])
  return { food, byExtra, extra, total, grand: foodCents + extras.reduce((s, e) => s + e.cents, 0) }
}
