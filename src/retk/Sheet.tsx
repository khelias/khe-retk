import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Locale, Text } from '@/lib/locale';
import { t } from '@/lib/i18n';

const copy = {
  close: { et: 'Sulge', en: 'Close' },
} satisfies Record<string, Text>;

interface SheetProps {
  locale: Locale;
  /** A sheet over the view, or a panel beside the day on a computer. */
  modal: boolean;
  onClose: () => void;
  /** The row that opened it, which gets the focus back on close. */
  opener: string;
  /** The pill beside the close button: a step's time, a stay's nights. */
  when?: string;
  title: string;
  children: ReactNode;
}

/**
 * What a row opens (ADR-015 point 1): a step of a day, a stay of the trip.
 * Escape, the close button and a tap on the backdrop close it; the page's
 * history closes it on Back.
 */
export function Sheet({ locale, modal, onClose, opener, when, title, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    const from = document.activeElement;
    if (modal) element.showModal();
    else element.show();
    element.querySelector<HTMLElement>('.retk-sheet__close')?.focus();
    // A non-modal panel hears Escape from inside it, or from the page when
    // nothing else has focus; the map's own Escape stays the map's.
    const onKey = (key: KeyboardEvent) => {
      if (key.key !== 'Escape' || key.defaultPrevented) return;
      const target = key.target instanceof Node ? key.target : null;
      if (target === document.body || element.contains(target)) onClose();
    };
    if (!modal) document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (element.open) element.close();
      // Focus goes back to what opened it, or, since a tap does not focus a
      // button in Safari, to the first row that opens the same thing; a map's
      // pin takes the focus itself, so it is never that row.
      if (from instanceof HTMLElement && from !== document.body && from.isConnected) from.focus({ preventScroll: true });
      else document.querySelector<HTMLElement>(`${opener}:not(.retk-pin)`)?.focus({ preventScroll: true });
    };
  }, [modal, onClose, opener]);

  return (
    <dialog
      ref={dialog}
      className={`retk-sheet ${modal ? 'retk-sheet--modal' : 'retk-sheet--panel'}`}
      aria-labelledby={titleId}
      onCancel={(cancel) => {
        cancel.preventDefault();
        onClose();
      }}
      onClick={(click) => {
        // A tap on the backdrop, outside the sheet's box, closes it.
        if (!modal || click.target !== dialog.current) return;
        const box = dialog.current.getBoundingClientRect();
        const inside = click.clientX >= box.left && click.clientX <= box.right && click.clientY >= box.top && click.clientY <= box.bottom;
        if (!inside) onClose();
      }}
    >
      <div className="retk-sheet__head">
        {when ? <span className="retk-sheet__when">{when}</span> : null}
        <button type="button" className="retk-sheet__close" aria-label={t(copy.close, locale)} onClick={onClose}>
          <X className="retk-icon" aria-hidden="true" />
        </button>
      </div>
      <h2 className="retk-sheet__title" id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
