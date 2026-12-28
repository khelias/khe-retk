import { useState, type CSSProperties, type ReactNode } from 'react';
import type { HeroArtKey } from '@/data/types';
import { contrast, coverColors, shade, tint } from './colors';

/** The few drawing colours a motif keeps whatever the trip colour (AGENTS.md
 *  rule 9): the sun, a pale sun or moon, snow and white trim, leaves, a trunk,
 *  a Falu-red cottage and the aurora. Everything else is a shade of the trip. */
const GOLD = '#F2B84B';
const PALE = '#FFE7B3';
const SNOW = '#F6EFE6';
const LEAF = '#2F7A45';
const TRUNK = '#5A3B24';
const FALU = '#A63A2C';
const AURORA = '#9BE3B8';

/** How far a ground runs past the drawing's box on each side: a cover wider
 *  than the box shows it (the svg draws outside its box). */
const WIDE = 1000;

/** Two rows of waves across the foot of the drawing, from `y`, out to both edges. */
function Sea({ fill, y }: { fill: string; y: number }) {
  const wave = (top: number) => {
    let d = `M${String(-WIDE)} ${String(top)}`;
    for (let x = -WIDE, up = true; x < 200 + WIDE; x += 50, up = !up) {
      d += ` Q ${String(x + 25)} ${String(up ? top - 7 : top + 7)} ${String(x + 50)} ${String(top)}`;
    }
    return `${d} V120 H${String(-WIDE)}Z`;
  };
  return (
    <>
      <path d={wave(y)} fill={shade(fill, 0.25)} />
      <path d={wave(y + 8)} fill={shade(fill, 0.4)} />
    </>
  );
}

/** A flat ground at `y` across the foot of the drawing, out to both edges. */
function Ground({ fill, y }: { fill: string; y: number }) {
  return <path d={`M${String(-WIDE)} 120 V${String(y)} H${String(200 + WIDE)} V120Z`} fill={fill} />;
}

function Palm({ x, y, trunk = TRUNK, leaves = LEAF }: { x: number; y: number; trunk?: string; leaves?: string }) {
  const top = `${String(x + 20)} ${String(y - 56)}`;
  return (
    <>
      <path d={`M${String(x)} ${String(y)} C ${String(x + 2)} ${String(y - 24)} ${String(x + 8)} ${String(y - 42)} ${top}`} fill="none" stroke={trunk} strokeWidth="4" strokeLinecap="round" />
      <path
        d={`M${top} c -14 -6 -26 -2 -34 8 M${top} c -4 -14 -14 -20 -26 -18 M${top} c 12 -12 26 -12 34 -4 M${top} c 16 2 24 12 26 22`}
        fill="none"
        stroke={leaves}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  );
}

/** On a yellow trip the sun would vanish: there it is the pale one. */
const sunOn = (fill: string): string => (contrast(GOLD, fill) < 1.4 ? PALE : GOLD);

/** One motif per `heroArt`, drawn flat on the trip colour in a 200 x 120
 *  box whose foot stands on the cover's band. */
function motif(kind: HeroArtKey, fill: string): ReactNode {
  const s = (amount: number) => shade(fill, amount);
  const SUN = sunOn(fill);
  switch (kind) {
    case 'beach-tropic':
      return (
        <>
          <circle cx="150" cy="38" r="18" fill={SUN} />
          <Sea fill={fill} y={104} />
          <Palm x={70} y={108} />
        </>
      );
    case 'beach-med':
      return (
        <>
          <circle cx="146" cy="34" r="15" fill={SUN} />
          <path d="M6 104 Q 44 80 88 104Z" fill={s(0.3)} />
          <Sea fill={fill} y={102} />
          <path d="M116 98 H152 L146 104 H122Z" fill={s(0.6)} />
          <path d="M134 95 V66 L152 95Z" fill={SNOW} />
        </>
      );
    case 'beach-sunset':
      return (
        <>
          <path d="M56 104 A44 44 0 0 1 144 104Z" fill={PALE} />
          <Ground y={104} fill={s(0.3)} />
          <path d="M80 110 H120 M90 116 H110" stroke={PALE} strokeWidth="2.5" strokeLinecap="round" />
          <Palm x={158} y={106} trunk={s(0.6)} leaves={s(0.6)} />
        </>
      );
    case 'city-day':
      return (
        <>
          <circle cx="160" cy="30" r="13" fill={SUN} />
          <path
            d="M0 120 V96 H18 V84 H32 V96 H44 V70 L52 56 L60 70 V96 H74 V88 H92 V96 H106 V78 Q 118 58 130 78 V96 H144 V84 H160 V96 H176 V90 H200 V120Z"
            fill={s(0.3)}
          />
          <Ground y={108} fill={s(0.45)} />
          <path d="M40 108 V102 H70 V108Z M120 108 V104 H160 V108Z" fill={s(0.45)} />
        </>
      );
    case 'city-dusk':
      return (
        <>
          <circle cx="150" cy="30" r="11" fill={PALE} />
          <circle cx="156" cy="26" r="10" fill={fill} />
          <path
            d="M0 120 V90 H20 V76 H38 V90 H50 V62 H66 V90 H80 V52 L88 40 L96 52 V90 H112 V70 H132 V90 H146 V80 H170 V90 H200 V120Z"
            fill={s(0.5)}
          />
          <path d="M24 82 h4 v5 h-4Z M54 70 h4 v5 h-4Z M54 82 h4 v5 h-4Z M86 62 h4 v5 h-4Z M86 76 h4 v5 h-4Z M118 78 h4 v5 h-4Z M154 86 h4 v4 h-4Z" fill={PALE} />
          <Ground y={110} fill={s(0.62)} />
        </>
      );
    case 'mountains':
      return (
        <>
          <path d="M0 120 L40 70 L62 92 L96 46 L140 104 L160 86 L200 120Z" fill={s(0.35)} />
          <path d="M96 46 L84 62 L92 60 L98 66 L104 58 L109 62Z M40 70 L33 79 L40 77 L46 78Z" fill={SNOW} />
          <Ground y={110} fill={s(0.5)} />
          <path d="M0 110 L30 104 L70 116 L120 98 L170 114 L200 106 L230 110 V120 H0Z" fill={s(0.5)} />
        </>
      );
    case 'aurora':
      return (
        <>
          <path d="M10 44 Q 60 12 110 38 T 200 30" fill="none" stroke={AURORA} strokeWidth="6" strokeLinecap="round" opacity="0.7" />
          <path d="M0 62 Q 50 38 100 58 T 200 48" fill="none" stroke={AURORA} strokeWidth="3" strokeLinecap="round" opacity="0.5" />
          <path d="M30 14 h2 v2 h-2Z M150 12 h2 v2 h-2Z M176 64 h2 v2 h-2Z M70 70 h2 v2 h-2Z" fill={SNOW} />
          <path d="M24 114 L38 78 L52 114Z M50 114 L60 88 L70 114Z M140 114 L154 74 L168 114Z M164 114 L174 92 L184 114Z" fill={s(0.5)} />
          <Ground y={112} fill={SNOW} />
          <path d="M0 112 Q 100 104 200 112Z" fill={SNOW} />
        </>
      );
    case 'pyramids':
      return (
        <>
          <circle cx="152" cy="32" r="15" fill={SUN} />
          <Ground y={114} fill={s(0.3)} />
          <path d="M36 120 L88 54 L140 120Z" fill={s(0.25)} />
          <path d="M88 54 L140 120 L106 120Z" fill={s(0.45)} />
          <path d="M128 120 L156 84 L184 120Z" fill={s(0.25)} />
          <path d="M156 84 L184 120 L166 120Z" fill={s(0.45)} />
        </>
      );
    case 'mesa':
      return (
        <>
          <circle cx="44" cy="32" r="14" fill={SUN} />
          <path d="M0 120 V96 L14 92 L22 68 H84 L94 92 L112 96 V120Z" fill={s(0.35)} />
          <path d="M104 120 V100 L122 98 L130 78 H160 L168 98 L200 102 V120Z" fill={s(0.5)} />
          <Ground y={110} fill={s(0.5)} />
          <path d="M178 120 V80 M178 102 H168 V90 M178 96 H188 V86" fill="none" stroke={LEAF} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'cottage':
      return (
        <>
          <circle cx="160" cy="32" r="10" fill={PALE} />
          <Ground y={112} fill={s(0.35)} />
          <path d="M26 120 L40 76 L54 120Z M150 120 L163 84 L176 120Z" fill={LEAF} />
          <path d="M70 84 H126 V120 H70Z" fill={FALU} />
          <path d="M64 86 L98 60 L132 86Z" fill={s(0.55)} />
          <path d="M70 84 h3 v36 h-3Z M123 84 h3 v36 h-3Z M78 92 h12 v12 h-12Z M106 92 h12 v12 h-12Z M92 100 h12 v20 h-12Z" fill={SNOW} />
        </>
      );
    case 'tower':
      return (
        <path
          d="M72 120 L87 82 L94 46 L98 22 L100 10 L102 22 L106 46 L113 82 L128 120 M84 88 H116 M92 56 H108 M86 120 Q 100 100 114 120"
          fill="none"
          stroke={SNOW}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      );
    case 'arch':
      return (
        <>
          <circle cx="160" cy="28" r="13" fill={SUN} />
          <path d="M28 120 V70 Q 100 54 172 70 V120Z" fill={s(0.35)} />
          <path
            d="M40 120 V102 a8 8 0 0 1 16 0 V120Z M68 120 V102 a8 8 0 0 1 16 0 V120Z M96 120 V102 a8 8 0 0 1 16 0 V120Z M124 120 V102 a8 8 0 0 1 16 0 V120Z M152 120 V102 a8 8 0 0 1 12 0 V120Z M42 90 V82 a6 6 0 0 1 12 0 V90Z M70 90 V82 a6 6 0 0 1 12 0 V90Z M98 90 V82 a6 6 0 0 1 12 0 V90Z M126 90 V82 a6 6 0 0 1 12 0 V90Z"
            fill={fill}
          />
        </>
      );
    case 'harbour':
      return (
        <>
          <path d="M16 104 V72 L28 58 L40 72 V104Z M76 104 V66 L88 50 L100 66 V104Z M136 104 V74 L148 60 L160 74 V104Z" fill={s(0.3)} />
          <path d="M40 104 V78 L52 64 L64 78 V104Z M100 104 V76 L112 62 L124 76 V104Z M160 104 V70 L172 56 L184 70 V104Z" fill={s(0.48)} />
          <path d="M24 80 h8 v8 h-8Z M84 74 h8 v8 h-8Z M144 82 h8 v8 h-8Z M108 84 h8 v8 h-8Z" fill={tint(fill, 0.55)} />
          <Sea fill={shade(fill, 0.3)} y={106} />
        </>
      );
  }
}

interface CoverProps {
  /** The trip's stored colour; without one, the default trip colour. */
  color?: string;
  art?: HeroArtKey;
  /** A photo's address, in place of the drawing while it loads; the drawing is the fallback. */
  photo?: string;
  /** That photo at 800 px, which a phone takes on the shelf. */
  smallPhoto?: string;
  /** The photo waits until the cover is near the screen. */
  lazy?: boolean;
  /** Told when that photo does not load. */
  onPhotoFail?: () => void;
  /** A stock photo's URL (the trip's hero), for a trip with no picked photo. */
  image?: string;
  /** The photo's text alternative: the trip's title. */
  alt?: string;
  /** The look-back's hero: the photo fills the whole cover, under a flat band. */
  hero?: boolean;
  /** Put the drawing at the end of a wide cover, leaving the start for text. */
  artAtEnd?: boolean;
  /** A line over the drawing, at its top. */
  over?: ReactNode;
  /** The band: the title and its facts. */
  children: ReactNode;
}

export type Sky = 'sun' | 'cloud' | 'rain';

/** Where the sun stands in each sky: alone in the middle, else up behind the cloud. */
const SUN_AT: Record<Sky, { cx: number; cy: number; r: number }> = {
  sun: { cx: 48, cy: 48, r: 24 },
  cloud: { cx: 58, cy: 40, r: 19 },
  rain: { cx: 58, cy: 32, r: 19 },
};

/** A day's sky drawn as a small cover, on the trip colour: the sun, a cloud
 *  over it, rain under that. */
export function WeatherArt({ color, sky, size }: { color?: string; sky: Sky; size: number }) {
  const { fill } = coverColors(color);
  return (
    <svg className="retk-art" viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" focusable="false">
      <rect width="96" height="96" fill={fill} />
      <circle {...SUN_AT[sky]} fill={sunOn(fill)} />
      {sky === 'sun' ? null : (
        <g fill={SNOW} transform={`translate(0 ${sky === 'rain' ? '-2' : '6'})`}>
          <circle cx="30" cy="52" r="11" />
          <circle cx="44" cy="47" r="14" />
          <circle cx="58" cy="54" r="9" />
          <rect x="21" y="51" width="46" height="12" rx="6" />
        </g>
      )}
      {sky === 'rain' ? <path d="M33 68l-4 10M48 68l-4 10M63 68l-4 10" stroke={SNOW} strokeWidth="5" strokeLinecap="round" /> : null}
    </svg>
  );
}

/**
 * A trip's cover on the shelf (ADR-016) and the look-back's hero: its picked
 * photo, else its stock hero photo, else its `heroArt` drawn flat on the trip
 * colour, the title on a darker band below it (ADR-015 point 4). A drawing is
 * decorative, so the words are all in the band and the line over it.
 */
export function Cover({ color, art, photo, smallPhoto, lazy, onPhotoFail, image, alt = '', hero = false, artAtEnd = false, over, children }: CoverProps) {
  const [failed, setFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const colors = coverColors(color);
  const style = { '--cover-fill': colors.fill, '--cover-band': colors.band, '--cover-on-band': colors.onBand } as CSSProperties;
  const shown = photo && !failed ? photo : undefined;
  const stock = !shown && image && !imageFailed ? image : undefined;
  return (
    <span className={`retk-cover${hero ? ' retk-cover--hero' : ''}${shown || stock ? ' has-photo' : ''}`} style={style}>
      <span className="retk-cover__art">
        {shown ? (
          <PickedPhoto src={shown} small={smallPhoto} lazy={lazy} className="retk-cover__photo" alt={alt} onFail={() => { setFailed(true); onPhotoFail?.(); }} />
        ) : stock ? (
          <img className="retk-cover__photo" src={stock} alt={alt} onError={() => { setImageFailed(true); }} />
        ) : art ? (
          <svg viewBox="0 0 200 120" overflow="visible" preserveAspectRatio={artAtEnd ? 'xMaxYMax meet' : 'xMidYMax meet'} aria-hidden="true" focusable="false">
            {motif(art, colors.fill)}
          </svg>
        ) : null}
        {over ? <span className="retk-cover__over">{over}</span> : null}
      </span>
      <span className="retk-cover__band">{children}</span>
    </span>
  );
}

/** A trip's photo: in the atlas a pick from the deploy's `/photos/` (ADR-010 point 2), in the demo a
 *  licensed file (ADR-018). It removes itself if the file
 *  fails, so what stands behind it (a cover's drawing) shows instead; `onFail` tells the owner. */
export function PickedPhoto({ src, small, className, alt, lazy = false, onFail }: { src: string; small?: string; className?: string; alt: string; lazy?: boolean; onFail?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      // Before the address, which starts the download.
      loading={lazy ? 'lazy' : undefined}
      className={className}
      // On a phone about twice its cover's pixels is enough; a wide, sharp screen takes the whole photo.
      sizes={small ? '(min-width: 600px) 600px, 250px' : undefined}
      srcSet={small ? `${small} 800w, ${src} 1600w` : undefined}
      src={src}
      alt={alt}
      onError={() => {
        setFailed(true);
        onFail?.();
      }}
    />
  );
}
