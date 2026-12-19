interface Props { hide: boolean; }

export function SplashScreen({ hide }: Props) {
  return (
    <div className={`splash-screen ${hide ? 'hide' : ''}`} aria-hidden={hide}>
      <div className="splash-stage" aria-label="Fotos Salve - enviando para a nuvem">
        <svg className="splash-logo splash-logo-hero" viewBox="0 0 320 320" fill="none" xmlns="http://www.w3.org/2000/svg" role="img">
          <defs>
            <linearGradient id="sg1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-2)" />
            </linearGradient>
            <linearGradient id="sg2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-2)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.75" />
            </linearGradient>
            <filter id="glow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="softGlow" x="-20%" y="-20%" width="140%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* soft ground glow */}
          <ellipse className="splash-ground" cx="160" cy="292" rx="78" ry="10" fill="var(--accent)" fillOpacity="0.18" />

          {/* cloud (destination) */}
          <g className="splash-cloud" filter="url(#glow)">
            <path d="M228 92c0-24.3-19.7-44-44-44-18.03 0-33.55 10.84-40.36 26.37C139.06 70.84 133.63 68.8 127.8 68.8c-14.58 0-26.4 11.82-26.4 26.4 0 1.12.07 2.23.21 3.32C88.43 101.33 78.5 113.3 78.5 127.1c0 15.8 12.8 28.6 28.6 28.6h116.6c18.23 0 33-14.77 33-33 0-15.25-10.34-28.08-24.38-31.84-.12-4.08-.32 1.14-.32 1.14z" fill="url(#sg2)" fillOpacity="0.30" stroke="url(#sg1)" strokeWidth="2.6" />
            <path d="M126 150h88" stroke="var(--accent-2)" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.35" />
            {/* cloud check / receive indicator */}
            <g className="splash-cloud-check">
              <circle cx="196" cy="126" r="13" fill="var(--accent)" fillOpacity="0.18" stroke="var(--accent-2)" strokeWidth="1.6" />
              <path d="M190 126l4 4 8-9" stroke="var(--accent-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>

          {/* sparkles around cloud */}
          <g className="splash-spark s1" fill="var(--accent-2)">
            <circle cx="74" cy="78" r="3" /><circle cx="74" cy="78" r="7" fill="none" stroke="var(--accent-2)" strokeWidth="1" opacity=".55" />
          </g>
          <g className="splash-spark s2" fill="var(--accent)">
            <circle cx="262" cy="132" r="2.8" /><circle cx="262" cy="132" r="6.5" fill="none" stroke="var(--accent)" strokeWidth="1" opacity=".55" />
          </g>
          <g className="splash-spark s3" fill="var(--accent-2)">
            <circle cx="250" cy="66" r="2.2" />
          </g>

          {/* upload arrow trail (static guide) */}
          <g className="splash-trail" stroke="url(#sg1)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="5 7" opacity="0.45">
            <path d="M160 255 L160 168" />
          </g>

          {/* moving arrow particles going up */}
          <g className="splash-rise r1" fill="var(--accent-2)">
            <path d="M160 210l-6 7h4v8h4v-8h4l-6-7z" />
          </g>
          <g className="splash-rise r2" fill="var(--accent)" opacity="0.9">
            <path d="M142 235l-5 6h3.5v6h3v-6h3.5l-5-6z" />
          </g>
          <g className="splash-rise r3" fill="var(--accent)" opacity="0.9">
            <path d="M178 228l-5 6h3.5v6h3v-6h3.5l-5-6z" />
          </g>

          {/* PHONE group: animated upward toward cloud */}
          <g className="splash-phone" filter="url(#softGlow)">
            <rect x="118" y="188" width="84" height="132" rx="16" fill="url(#sg1)" fillOpacity="0.14" stroke="url(#sg1)" strokeWidth="2.8" />
            <rect x="126" y="204" width="68" height="96" rx="8" fill="var(--bg)" fillOpacity="0.60" stroke="var(--accent)" strokeWidth="1" strokeOpacity="0.35" />
            <rect x="148" y="194" width="24" height="4" rx="2" fill="var(--accent-2)" fillOpacity="0.75" />
            <circle cx="160" cy="310" r="5" fill="none" stroke="var(--accent-2)" strokeWidth="1.2" opacity=".75" />
            {/* content inside phone (photos/videos) */}
            <rect x="136" y="222" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.28" stroke="var(--accent-2)" strokeWidth="1.2" />
            <circle cx="143" cy="228" r="2.2" fill="var(--accent-2)" />
            <path d="M137 238l5-5 4 3 3-3 6 5v1h-18v-1z" fill="var(--accent-2)" fillOpacity="0.75" />
            <rect x="162" y="222" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.20" stroke="var(--accent-2)" strokeWidth="1.2" />
            <path d="M169 228l7 4-7 4v-8z" fill="var(--accent-2)" fillOpacity="0.85" />
            <rect x="136" y="246" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.20" stroke="var(--accent-2)" strokeWidth="1.2" />
            <circle cx="143" cy="252" r="2.2" fill="var(--accent-2)" />
            <path d="M137 262l5-5 4 3 3-3 6 5v1h-18v-1z" fill="var(--accent-2)" fillOpacity="0.75" />
            <rect x="162" y="246" width="22" height="18" rx="4" fill="var(--accent)" fillOpacity="0.28" stroke="var(--accent-2)" strokeWidth="1.2" />
            <path d="M169 252l7 4-7 4v-8z" fill="var(--accent-2)" fillOpacity="0.85" />
            {/* uploading indicator */}
            <g className="splash-phone-signal">
              <circle cx="150" cy="278" r="2.2" fill="var(--accent)" />
              <circle cx="160" cy="278" r="2.2" fill="var(--accent-2)" />
              <circle cx="170" cy="278" r="2.2" fill="var(--accent)" fillOpacity="0.5" />
            </g>
          </g>

          {/* motion swoosh behind phone */}
          <g className="splash-swoosh" stroke="var(--accent-2)" strokeLinecap="round" fill="none">
            <path d="M120 300c-10 6-16 10-20 14" strokeWidth="2" strokeOpacity="0.25" />
            <path d="M200 300c10 6 16 10 20 14" strokeWidth="2" strokeOpacity="0.25" />
            <path d="M132 312c-6 5-10 8-14 12" strokeWidth="1.6" strokeOpacity="0.18" />
            <path d="M188 312c6 5 10 8 14 12" strokeWidth="1.6" strokeOpacity="0.18" />
          </g>
        </svg>
      </div>

      <div className="splash-brand">Fotos Salve</div>
      <div className="splash-sub">Enviando suas memórias para a nuvem...</div>
      <div className="splash-progress" aria-hidden="true">
        <div className="splash-progress-fill" />
      </div>
    </div>
  );
}
