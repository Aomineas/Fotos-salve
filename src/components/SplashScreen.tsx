interface Props { hide: boolean; }

export function SplashScreen({ hide }: Props) {
  return (
    <div className={`splash-screen ${hide ? 'hide' : ''}`} aria-hidden={hide}>
      <svg className="splash-logo" viewBox="0 0 320 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fotos Salve">
        <defs>
          <linearGradient id="sg1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--accent-2)" />
          </linearGradient>
          <linearGradient id="sg2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-2)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.7" />
          </linearGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* cloud */}
        <g className="splash-cloud" filter="url(#glow)">
          <path d="M225 78c0-22.091-17.909-40-40-40-16.39 0-30.5 9.86-36.69 23.97C144.24 58.85 139.3 57 134 57c-13.255 0-24 10.745-24 24 0 1.02.07 2.03.19 3.02C98.03 86.57 89 97.45 89 110c0 14.36 11.64 26 26 26h106c16.569 0 30-13.431 30-30 0-13.86-9.4-25.52-22.16-28.94C228.94 73.06 225 72 225 72z" fill="url(#sg2)" fillOpacity="0.28" stroke="url(#sg1)" strokeWidth="2.4" />
          <path d="M132 112h76" stroke="var(--accent-2)" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.35" />
        </g>

        {/* sparkles */}
        <g className="splash-spark s1" fill="var(--accent-2)">
          <circle cx="88" cy="58" r="3" /><circle cx="88" cy="58" r="7" fill="none" stroke="var(--accent-2)" strokeWidth="1" opacity=".5" />
        </g>
        <g className="splash-spark s2" fill="var(--accent)">
          <circle cx="262" cy="118" r="2.5" /><circle cx="262" cy="118" r="6" fill="none" stroke="var(--accent)" strokeWidth="1" opacity=".5" />
        </g>
        <g className="splash-spark s3" fill="var(--accent-2)">
          <circle cx="248" cy="52" r="2" />
        </g>

        {/* phone */}
        <g className="splash-phone">
          <rect x="118" y="120" width="84" height="132" rx="16" fill="url(#sg1)" fillOpacity="0.12" stroke="url(#sg1)" strokeWidth="2.6" />
          <rect x="126" y="136" width="68" height="96" rx="8" fill="var(--bg)" fillOpacity="0.55" stroke="var(--accent)" strokeWidth="1" strokeOpacity="0.35" />
          <rect x="148" y="126" width="24" height="4" rx="2" fill="var(--accent-2)" fillOpacity="0.7" />
          <circle cx="160" cy="242" r="5" fill="none" stroke="var(--accent-2)" strokeWidth="1.2" opacity=".7" />
          {/* photo icon inside phone */}
          <rect x="136" y="156" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.25" stroke="var(--accent-2)" strokeWidth="1.2" />
          <circle cx="143" cy="162" r="2.2" fill="var(--accent-2)" />
          <path d="M137 172l5-5 4 3 3-3 6 5v1h-18v-1z" fill="var(--accent-2)" fillOpacity="0.7" />
          <rect x="162" y="156" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.18" stroke="var(--accent-2)" strokeWidth="1.2" />
          <path d="M169 162l7 4-7 4v-8z" fill="var(--accent-2)" fillOpacity="0.8" />
          <rect x="136" y="180" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.18" stroke="var(--accent-2)" strokeWidth="1.2" />
          <circle cx="143" cy="186" r="2.2" fill="var(--accent-2)" />
          <path d="M137 196l5-5 4 3 3-3 6 5v1h-18v-1z" fill="var(--accent-2)" fillOpacity="0.7" />
          <rect x="162" y="180" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.25" stroke="var(--accent-2)" strokeWidth="1.2" />
          <path d="M169 186l7 4-7 4v-8z" fill="var(--accent-2)" fillOpacity="0.8" />
          {/* upload progress dots */}
          <circle cx="150" cy="212" r="2" fill="var(--accent)" />
          <circle cx="160" cy="212" r="2" fill="var(--accent-2)" />
          <circle cx="170" cy="212" r="2" fill="var(--accent)" fillOpacity="0.5" />
        </g>

        {/* arrow phone -> cloud */}
        <g className="splash-arrow" stroke="url(#sg1)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M160 118V92" />
          <path d="M152 100l8-10 8 10" />
        </g>

        {/* motion trails */}
        <path d="M145 228c-10 8-18 12-24 14" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.25" />
        <path d="M175 228c10 8 18 12 24 14" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.25" />
      </svg>

      <div className="splash-brand">Fotos Salve</div>
      <div className="splash-sub">Suas memórias, seguras na nuvem</div>
      <div className="splash-bar" aria-hidden="true" />
    </div>
  );
}
