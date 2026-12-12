// Round profile picture, or coloured initials when there's no photo.
const COLORS = ['#D97757', '#4B7A5A', '#6E96C4', '#8A6BB0', '#B6802A', '#A9533F']

export default function Avatar({ name, photo, size = 96 }: { name: string; photo?: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?'
  const color = COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]
  const style = { width: size, height: size, borderRadius: '50%', flexShrink: 0 } as const
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={name} style={{ ...style, objectFit: 'cover' }} />
  }
  return (
    <span aria-hidden="true" style={{ ...style, background: color, color: '#FFFDF9', display: 'inline-grid', placeItems: 'center', fontWeight: 700, fontSize: size * 0.36 }}>
      {initials}
    </span>
  )
}
