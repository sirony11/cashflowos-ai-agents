// calculator with + − = keys (the 555 tab)
export default function CalcIcon({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block" }}>
      <rect x="3.5" y="1" width="17" height="22" rx="3.2" fill="#2B2620" />
      <rect x="6" y="3.4" width="12" height="4.2" rx="1" fill="#CFE8D5" />
      <rect x="6" y="9.4" width="5.4" height="5" rx="1.2" fill="#F3A712" />
      <rect x="12.6" y="9.4" width="5.4" height="5" rx="1.2" fill="#F3A712" />
      <path d="M8.7 10.7v2.4M7.5 11.9h2.4" stroke="#2B2620" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.8 11.9h2.4" stroke="#2B2620" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="6" y="16" width="12" height="5.2" rx="1.2" fill="#E4572E" />
      <path d="M10.2 17.7h3.6M10.2 19.5h3.6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

