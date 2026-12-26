import type { HeroArtKey } from '@/data/types';

/**
 * Themed, hand-drawn hero artwork for trips without a photo. Same flat, warm
 * illustration language as the day/stay emblems (see Emblem.tsx). One scene per
 * climate/place archetype; the trip title + scrim sit on top in TripPage, so the
 * art is decorative (aria-hidden).
 */
export function HeroArt({ kind }: { kind: HeroArtKey }) {
  return (
    <svg
      className="heroart"
      viewBox="0 0 660 210"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: '100%', height: '100%' }}
      aria-hidden="true"
    >
      {scene(kind)}
    </svg>
  );
}

function scene(kind: HeroArtKey) {
  switch (kind) {
    case 'beach-tropic':
      return beach({
        id: 'bt',
        sky: ['#7fd3d8', '#d3eff1'],
        sea: ['#2f9fb0', '#1c7f92'],
        sand: ['#f0dcb0', '#e6cf9c'],
        sun: '#f6c65a',
        palm: '#2f9f5f',
        trunk: '#8a5a30',
      });
    case 'beach-med':
      return beach({
        id: 'bm',
        sky: ['#49a3d6', '#c6e6f4'],
        sea: ['#1f6f9e', '#123f66'],
        sand: ['#ecd8a8', '#dcc38c'],
        sun: '#f4d574',
        palm: '#3a9f6a',
        trunk: '#7a5230',
      });
    case 'beach-sunset':
      return beach({
        id: 'bs',
        sky: ['#e97b52', '#f7cf8c'],
        sea: ['#6a5678', '#463a58'],
        sand: ['#e7c395', '#d3ac7d'],
        sun: '#ffe0a0',
        palm: '#2a2438',
        trunk: '#2a2438',
        sunR: 40,
        sunCy: 96,
      });
    case 'city-dusk':
      return city({
        id: 'cd',
        sky: ['#39325f', '#e79055'],
        building: '#211c38',
        window: '#f6c65a',
        glow: '#f2b06a',
        dusk: true,
      });
    case 'city-day':
      return city({
        id: 'cy',
        sky: ['#57a3d6', '#c7e3f1'],
        building: '#2a3a52',
        window: '#bcd6ea',
        glow: '#ffffff',
        dusk: false,
      });
    case 'mountains':
      return mountains();
    case 'aurora':
      return aurora();
    case 'pyramids':
      return pyramids();
    // The cover motifs of schema v24 have no roadbook scene of their own: the
    // nearest one stands in until the look-back replaces the roadbook's hero.
    case 'mesa':
      return mountains();
    case 'cottage':
      return scene('city-day');
    case 'harbour':
    case 'tower':
    case 'arch':
      return scene('city-dusk');
    default:
      return <rect width="660" height="210" fill="#d6e0dc" />;
  }
}

interface BeachPalette {
  id: string;
  sky: [string, string];
  sea: [string, string];
  sand: [string, string];
  sun: string;
  palm: string;
  trunk: string;
  sunR?: number;
  sunCy?: number;
}

/** Sea + sun + sand + palm. Palette drives the tropic / mediterranean / sunset variants. */
function beach(p: BeachPalette) {
  const sunR = p.sunR ?? 34;
  const sunCy = p.sunCy ?? 58;
  return (
    <>
      <defs>
        <linearGradient id={`${p.id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
        <linearGradient id={`${p.id}-sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sea[0]} />
          <stop offset="1" stopColor={p.sea[1]} />
        </linearGradient>
      </defs>
      <rect width="660" height="210" fill={`url(#${p.id}-sky)`} />
      <circle cx="516" cy={sunCy} r={sunR} fill={p.sun} />
      <circle cx="516" cy={sunCy} r={sunR + 15} fill={p.sun} opacity="0.18" />
      <ellipse cx="150" cy="46" rx="46" ry="12" fill="#ffffff" opacity="0.4" />
      <ellipse cx="316" cy="32" rx="60" ry="13" fill="#ffffff" opacity="0.28" />
      <path d="M0 122 q160 -16 330 0 q170 16 330 0 V210 H0 Z" fill={`url(#${p.id}-sea)`} />
      <path d="M398 122 q42 -30 84 -2 q-42 6 -84 2 Z" fill={p.sea[1]} opacity="0.65" />
      <path d="M0 166 q182 -20 362 -2 q158 14 298 6 V210 H0 Z" fill={p.sand[0]} />
      <path
        d="M0 166 q182 -20 362 -2 q158 14 298 6"
        stroke="#f2feff"
        strokeWidth="2"
        fill="none"
        opacity="0.55"
      />
      <path d="M0 184 q200 -10 400 0 q140 8 260 2 V210 H0 Z" fill={p.sand[1]} />
      <g transform="translate(98 178)">
        <path d="M0 0 q-7 -42 -3 -74" stroke={p.trunk} strokeWidth="6" fill="none" strokeLinecap="round" />
        <g fill={p.palm}>
          <path d="M-3 -74 q-30 -12 -50 2 q28 -2 50 8 Z" />
          <path d="M-3 -74 q-20 -28 -46 -28 q24 8 46 32 Z" />
          <path d="M-3 -74 q22 -30 50 -24 q-26 6 -50 28 Z" />
          <path d="M-3 -74 q32 -10 52 8 q-28 -4 -52 6 Z" />
          <path d="M-3 -74 q4 -32 -3 -50 q-6 24 3 52 Z" />
        </g>
        <circle cx="-3" cy="-74" r="4" fill={p.trunk} />
      </g>
    </>
  );
}

interface CityPalette {
  id: string;
  sky: [string, string];
  building: string;
  window: string;
  glow: string;
  dusk: boolean;
}

/** Layered skyline silhouette. Warm dusk or cool day variant. */
function city(p: CityPalette) {
  const rows = [0, 1, 2, 3];
  const cols = [0, 1, 2];
  return (
    <>
      <defs>
        <linearGradient id={`${p.id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="660" height="210" fill={`url(#${p.id}-sky)`} />
      {p.dusk ? (
        <>
          <circle cx="330" cy="150" r="34" fill={p.glow} opacity="0.9" />
          <circle cx="330" cy="150" r="60" fill={p.glow} opacity="0.22" />
        </>
      ) : (
        <>
          <ellipse cx="150" cy="50" rx="52" ry="13" fill="#ffffff" opacity="0.55" />
          <ellipse cx="470" cy="38" rx="64" ry="14" fill="#ffffff" opacity="0.4" />
          <circle cx="560" cy="52" r="26" fill="#ffffff" opacity="0.55" />
        </>
      )}
      {/* far skyline */}
      <path
        d="M0 138 h40 v-22 h34 v22 h30 v-40 h26 v40 h44 v-16 h30 v16 h40 v-30 h28 v30 h50 v-20 h30 v20 h44 v-34 h26 v34 h60 v-18 h30 v18 h58 V210 H0 Z"
        fill={p.building}
        opacity="0.5"
      />
      {/* near skyline with windows */}
      <g>
        <rect x="70" y="96" width="70" height="114" fill={p.building} />
        <rect x="150" y="60" width="52" height="150" fill={p.building} />
        <rect x="212" y="112" width="74" height="98" fill={p.building} />
        <rect x="300" y="80" width="46" height="130" fill={p.building} />
        <rect x="300" y="66" width="46" height="16" fill={p.building} />
        <rect x="320" y="52" width="6" height="14" fill={p.building} />
        <rect x="360" y="104" width="80" height="106" fill={p.building} />
        <rect x="452" y="74" width="50" height="136" fill={p.building} />
        <rect x="516" y="100" width="76" height="110" fill={p.building} />
      </g>
      <g fill={p.window} opacity={p.dusk ? 0.95 : 0.5}>
        {[80, 108].map((x) =>
          rows.map((r) => <rect key={`a${x}-${r}`} x={x} y={110 + r * 22} width="9" height="11" />),
        )}
        {[160, 178].map((x) =>
          [0, 1, 2, 3, 4].map((r) => (
            <rect key={`b${x}-${r}`} x={x} y={74 + r * 24} width="9" height="12" />
          )),
        )}
        {cols.map((c) =>
          rows.map((r) => (
            <rect key={`c${c}-${r}`} x={224 + c * 20} y={126 + r * 18} width="9" height="9" />
          )),
        )}
        {[310, 328].map((x) =>
          [0, 1, 2, 3, 4].map((r) => (
            <rect key={`d${x}-${r}`} x={x} y={92 + r * 22} width="8" height="11" />
          )),
        )}
        {[372, 392, 412].map((x) =>
          rows.map((r) => <rect key={`e${x}-${r}`} x={x} y={118 + r * 20} width="9" height="10" />),
        )}
        {[462, 482].map((x) =>
          [0, 1, 2, 3, 4].map((r) => (
            <rect key={`f${x}-${r}`} x={x} y={88 + r * 24} width="9" height="12" />
          )),
        )}
        {[528, 548, 568].map((x) =>
          rows.map((r) => <rect key={`g${x}-${r}`} x={x} y={114 + r * 20} width="9" height="10" />),
        )}
      </g>
    </>
  );
}

/** Layered ranges over a still lake, low sun. */
function mountains() {
  return (
    <>
      <defs>
        <linearGradient id="mt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ec6e2" />
          <stop offset="1" stopColor="#e3f1f6" />
        </linearGradient>
        <linearGradient id="mt-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe2e8" />
          <stop offset="1" stopColor="#8fc0c9" />
        </linearGradient>
      </defs>
      <rect width="660" height="210" fill="url(#mt-sky)" />
      <circle cx="150" cy="58" r="26" fill="#f7dd8a" />
      <circle cx="150" cy="58" r="40" fill="#f7dd8a" opacity="0.2" />
      <ellipse cx="430" cy="44" rx="58" ry="12" fill="#ffffff" opacity="0.45" />
      {/* back range */}
      <path d="M0 118 L120 60 L210 108 L320 54 L430 110 L540 68 L660 116 V150 H0 Z" fill="#7f9bb5" />
      {/* mid range */}
      <path d="M0 140 L110 92 L220 138 L330 86 L450 140 L560 100 L660 142 V210 H0 Z" fill="#4f7a6a" />
      {/* snow caps */}
      <g fill="#eef6f6" opacity="0.9">
        <path d="M320 54 l18 26 q-18 -8 -36 2 Z" />
        <path d="M120 60 l16 24 q-16 -8 -32 2 Z" />
      </g>
      {/* front ridge / forest */}
      <path d="M0 158 L120 120 L250 160 L360 122 L480 162 L600 128 L660 150 V210 H0 Z" fill="#2f5a44" />
      {/* lake */}
      <path d="M0 176 q160 -6 330 0 q170 6 330 0 V210 H0 Z" fill="url(#mt-lake)" />
      <g stroke="#eef6f6" strokeWidth="2" fill="none" opacity="0.4">
        <path d="M60 186 q40 -4 80 0" />
        <path d="M420 190 q50 -4 100 0" />
      </g>
    </>
  );
}

/** Northern lights over a snowy foreground with pines. */
function aurora() {
  const stars: Array<[number, number, number]> = [
    [60, 40, 1.4],
    [120, 66, 1],
    [200, 34, 1.6],
    [280, 58, 1],
    [360, 30, 1.3],
    [430, 62, 1],
    [500, 40, 1.5],
    [560, 70, 1],
    [610, 44, 1.2],
  ];
  return (
    <>
      <defs>
        <linearGradient id="au-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c1c38" />
          <stop offset="1" stopColor="#123a4a" />
        </linearGradient>
        <linearGradient id="au-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fe0a4" stopOpacity="0" />
          <stop offset="0.5" stopColor="#54d6b0" stopOpacity="0.75" />
          <stop offset="1" stopColor="#3fb0c4" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="au-band2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ad6ff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#6fb6e6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#6fb6e6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="660" height="210" fill="url(#au-sky)" />
      {stars.map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#eaf6ff" opacity="0.85" />
      ))}
      <path d="M-20 40 q180 70 340 20 q160 -50 360 10 V96 q-190 -46 -360 4 q-170 46 -340 -8 Z" fill="url(#au-band)" />
      <path d="M-20 76 q200 60 380 14 q150 -40 320 12 V128 q-180 -44 -330 0 q-180 44 -370 -8 Z" fill="url(#au-band2)" />
      {/* snowy hills */}
      <path d="M0 150 q170 -26 340 -6 q160 18 320 4 V210 H0 Z" fill="#d7e8f0" />
      <path d="M0 172 q190 -16 380 0 q150 12 280 4 V210 H0 Z" fill="#eef6fb" />
      {/* pines */}
      <g fill="#12332a">
        {[
          [70, 158],
          [110, 164],
          [560, 156],
          [600, 162],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M0 0 l-11 0 l7 -14 l-6 0 l7 -14 l-5 0 l8 -16 l8 16 l-5 0 l7 14 l-6 0 l7 14 l-11 0 l0 8 l-8 0 Z" />
          </g>
        ))}
      </g>
    </>
  );
}

/** Pyramids on the dunes under a warm sky. */
function pyramids() {
  return (
    <>
      <defs>
        <linearGradient id="py-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2bf70" />
          <stop offset="1" stopColor="#f8e6b8" />
        </linearGradient>
      </defs>
      <rect width="660" height="210" fill="url(#py-sky)" />
      <circle cx="330" cy="70" r="36" fill="#f6b24a" />
      <circle cx="330" cy="70" r="54" fill="#f6b24a" opacity="0.2" />
      {/* far pyramid */}
      <path d="M470 150 L536 66 L602 150 Z" fill="#c99050" />
      <path d="M536 66 L602 150 L536 150 Z" fill="#b57c3e" />
      {/* main pyramids */}
      <path d="M96 150 L192 40 L288 150 Z" fill="#cf9552" />
      <path d="M192 40 L288 150 L192 150 Z" fill="#bd803f" />
      <path d="M250 150 L322 66 L394 150 Z" fill="#c99050" />
      <path d="M322 66 L394 150 L322 150 Z" fill="#b57c3e" />
      {/* dunes */}
      <path d="M0 146 q180 -14 360 -2 q160 12 300 4 V210 H0 Z" fill="#e8c98a" />
      <path d="M0 170 q200 -12 400 0 q140 10 260 2 V210 H0 Z" fill="#d9b473" />
      <path d="M0 190 q220 -8 440 2 q120 6 220 0 V210 H0 Z" fill="#caa25f" />
      {/* desert palm */}
      <g transform="translate(612 168)">
        <path d="M0 0 q-6 -34 -2 -58" stroke="#7a5230" strokeWidth="5" fill="none" strokeLinecap="round" />
        <g fill="#3a8f5a">
          <path d="M-2 -58 q-24 -10 -40 2 q22 -2 40 6 Z" />
          <path d="M-2 -58 q-16 -22 -38 -22 q20 6 38 26 Z" />
          <path d="M-2 -58 q18 -24 40 -18 q-22 4 -40 22 Z" />
          <path d="M-2 -58 q26 -8 42 6 q-24 -4 -42 4 Z" />
        </g>
      </g>
    </>
  );
}
