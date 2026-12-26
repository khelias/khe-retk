import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface DisclosureProps {
  label: string;
  /** Glyph rendered inside the toggle, before the label. */
  icon?: ReactNode;
  /** Small trailing count, e.g. the number of rows inside. */
  count?: number;
  defaultOpen?: boolean;
  /** Set together with `onToggle` when something outside opens the block too:
   *  the day index opens the fold of past days (ADR-003). */
  open?: boolean;
  onToggle?: (open: boolean) => void;
  /** Extra class on the wrapper, so a section can size its own body. */
  className?: string;
  children: ReactNode;
}

/**
 * A collapsible block whose body stays in the DOM.
 *
 * `<details>` would be less code, but its contents live in a UA-controlled slot
 * that an author stylesheet cannot reliably force open — and the trip page is
 * also the A4 plan for the car, where every collapsed section has to print.
 *
 * Collapsing is a class rather than the `hidden` attribute for the same reason.
 * Tailwind's preflight ships `[hidden] { display: none !important }` inside
 * `@layer base`, and for important declarations the cascade reverses layer
 * order — an unlayered `!important` is the weakest of all — so the print rule
 * could not reopen it and every collapsed block printed as a bare heading.
 * `display: none` on a class removes the body from the accessibility tree and
 * from tab order exactly as `hidden` would; `aria-expanded` on the toggle
 * carries the semantics.
 */
export function Disclosure({
  label,
  icon,
  count,
  defaultOpen = false,
  open: controlled,
  onToggle,
  className,
  children,
}: DisclosureProps) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  const bodyId = useId();
  return (
    <div className={`disclosure ${open ? 'is-open' : ''} ${className ?? ''}`}>
      <button
        type="button"
        className="disclosure__toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          if (controlled === undefined) setOwn(!open);
          onToggle?.(!open);
        }}
      >
        <ChevronDown className="disclosure__chevron" aria-hidden="true" />
        {icon}
        <span>{label}</span>
        {count === undefined ? null : <span className="disclosure__count">{count}</span>}
      </button>
      <div className={`disclosure__body ${open ? '' : 'is-collapsed'}`} id={bodyId}>
        {children}
      </div>
    </div>
  );
}
