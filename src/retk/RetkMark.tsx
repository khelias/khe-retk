/** The retk mark, the app icon (`install/retk.svg`) on a rounded tile: the
 *  road driven, its start and the pin at its end. */
export function RetkMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      <rect width="160" height="160" rx="36" fill="#E8743B" />
      <path d="M38 120 C 34 70 84 64 88 96 C 92 128 132 116 120 56" fill="none" stroke="#17120F" strokeWidth="13" strokeLinecap="round" />
      <circle cx="38" cy="120" r="11" fill="#17120F" />
      <circle cx="120" cy="44" r="16" fill="#F6EFE6" stroke="#17120F" strokeWidth="6" />
    </svg>
  );
}
