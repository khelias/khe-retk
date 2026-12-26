import type { EmblemKey } from '@/data/types';

/** Small square emblems shown in day cards and stay cards. */
export function Emblem({ name }: { name: EmblemKey }) {
  return (
    <div className="emblem">
      <svg viewBox="0 0 54 54" aria-hidden="true">{emblemBody(name)}</svg>
    </div>
  );
}

function emblemBody(name: EmblemKey) {
  switch (name) {
    case 'ferry':
      return (
        <>
          <rect width="54" height="54" fill="#bfe0e4" />
          <circle cx="41" cy="15" r="7" fill="#f0b64f" />
          <path d="M0 40 q13 -5 27 0 q14 5 27 0 V54 H0 Z" fill="#5aa6ad" />
          <path d="M11 30 h30 l-4 8 a2 2 0 0 1 -1.7 1 H16.7 a2 2 0 0 1 -1.7 -1 Z" fill="#ffffff" />
          <rect x="11" y="27" width="30" height="4" fill="#d9584a" />
          <rect x="16" y="19" width="22" height="9" rx="1.5" fill="#ffffff" />
          <rect x="22" y="12" width="12" height="7" rx="1.5" fill="#ffffff" />
          <g fill="#5aa6ad">
            <rect x="18" y="21.5" width="3.5" height="4" />
            <rect x="25" y="21.5" width="3.5" height="4" />
            <rect x="32" y="21.5" width="3.5" height="4" />
          </g>
          <rect x="26" y="6" width="4" height="7" fill="#d9584a" />
        </>
      );
    case 'waterpark':
      return (
        <>
          <rect width="54" height="54" fill="#c3e6ef" />
          <rect x="6" y="36" width="42" height="12" rx="3" fill="#3fa1c2" />
          <path d="M15 12 C 34 12, 26 32, 42 36" stroke="#f0a94a" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="15" cy="12" r="4.5" fill="#f0a94a" />
          <g fill="#ffffff">
            <circle cx="20" cy="34" r="2.6" />
            <circle cx="27" cy="38" r="2" />
            <circle cx="33" cy="34" r="2.6" />
          </g>
        </>
      );
    case 'cottage':
      return (
        <>
          <rect width="54" height="54" fill="#d3e7cf" />
          <rect x="14" y="26" width="26" height="18" fill="#bd463a" />
          <path d="M10 27 L27 12 L44 27 Z" fill="#8f3128" />
          <rect x="33" y="16" width="4" height="7" fill="#8f3128" />
          <rect x="24" y="33" width="7" height="11" fill="#f0d9a8" />
          <rect x="17" y="30" width="6" height="6" fill="#f2c14e" />
          <rect x="31" y="30" width="6" height="6" fill="#f2c14e" />
        </>
      );
    case 'zoo':
      return (
        <>
          <rect width="54" height="54" fill="#f3e3c0" />
          <circle cx="16" cy="22" r="3.4" fill="#e0982a" />
          <circle cx="38" cy="22" r="3.4" fill="#e0982a" />
          <circle cx="27" cy="28" r="15" fill="#e0982a" />
          <circle cx="27" cy="28" r="10.5" fill="#f6cd72" />
          <circle cx="22.5" cy="26" r="1.7" fill="#5a3a1a" />
          <circle cx="31.5" cy="26" r="1.7" fill="#5a3a1a" />
          <path d="M25 31 h4 l-2 2.2 Z" fill="#8f5a25" />
          <path d="M23.5 35 q3.5 2.4 7 0" stroke="#8f5a25" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </>
      );
    case 'home':
      return (
        <>
          <rect width="54" height="54" fill="#bfe0dd" />
          <path d="M12 28 L27 15 L42 28 V44 H12 Z" fill="#0e3a40" />
          <path d="M9 29 L27 13 L45 29" stroke="#0e3a40" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <path d="M27 40 l-5 -5 a3 3 0 0 1 5 -3.4 a3 3 0 0 1 5 3.4 Z" fill="#f0b64f" />
        </>
      );
    case 'hotel-house':
      return (
        <>
          <rect width="54" height="54" fill="#d3e7cf" />
          <rect x="14" y="26" width="26" height="18" fill="#bd463a" />
          <path d="M10 27 L27 12 L44 27 Z" fill="#8f3128" />
          <rect x="24" y="33" width="7" height="11" fill="#f0d9a8" />
          <rect x="17" y="30" width="6" height="6" fill="#f2c14e" />
          <rect x="31" y="30" width="6" height="6" fill="#f2c14e" />
        </>
      );
    case 'hotel-building':
      return (
        <>
          <rect width="54" height="54" fill="#cfe0e2" />
          <rect x="12" y="14" width="30" height="30" rx="2" fill="#0e3a40" />
          <g fill="#f0b64f">
            <rect x="16" y="18" width="5" height="5" />
            <rect x="24.5" y="18" width="5" height="5" />
            <rect x="33" y="18" width="5" height="5" />
            <rect x="16" y="26" width="5" height="5" />
            <rect x="24.5" y="26" width="5" height="5" />
            <rect x="33" y="26" width="5" height="5" />
          </g>
          <rect x="23" y="35" width="8" height="9" fill="#f0b64f" />
        </>
      );
    case 'sun':
      return (
        <>
          <rect width="54" height="54" fill="#f3e3c0" />
          <circle cx="27" cy="27" r="10" fill="#e0982a" />
          <g stroke="#e0982a" strokeWidth="2.4" strokeLinecap="round">
            <path d="M27 8 V13" /><path d="M27 41 V46" /><path d="M8 27 H13" /><path d="M41 27 H46" />
            <path d="M14 14 L17.5 17.5" /><path d="M36.5 36.5 L40 40" /><path d="M40 14 L36.5 17.5" /><path d="M17.5 36.5 L14 40" />
          </g>
        </>
      );
    case 'canyon':
      return (
        <>
          <rect width="54" height="54" fill="#f0d9c0" />
          <path d="M0 44 L12 24 L20 34 L30 16 L40 30 L54 20 V54 H0 Z" fill="#bd6a3a" />
          <path d="M0 48 L14 34 L24 44 L34 30 L44 42 L54 34 V54 H0 Z" fill="#8f4a28" />
        </>
      );
    default:
      return <rect width="54" height="54" fill="#d6e0dc" />;
  }
}
