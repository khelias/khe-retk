import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Locale, Text } from '@/lib/locale';
import { t } from '@/lib/i18n';
import { PickedPhoto } from './Cover';
import { OpenPhoto } from './open-photo';

const copy = {
  open: { et: 'Ava foto suurelt', en: 'Open the photo' },
  close: { et: 'Sulge', en: 'Close' },
  before: { et: 'Eelmine foto', en: 'Previous photo' },
  after: { et: 'Järgmine foto', en: 'Next photo' },
  missing: { et: 'Seda fotot ei saanud laadida.', en: 'This photo could not be loaded.' },
} satisfies Record<string, Text>;

/** A photo that a tap opens over the whole screen (`PhotoViewer`). */
export function TapPhoto({ src, className = '', alt = '', lazy, locale }: { src: string; className?: string; alt?: string; lazy?: boolean; locale: Locale }) {
  const open = useContext(OpenPhoto);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  if (!open) return <PickedPhoto src={src} className={className} alt={alt} lazy={lazy} />;
  const label = t(copy.open, locale);
  return (
    <button type="button" className={`retk-photo ${className}`} data-photo={src} aria-label={alt ? `${label}: ${alt}` : label} onClick={() => { open(src); }}>
      <PickedPhoto src={src} alt={alt} lazy={lazy} onFail={() => { setFailed(true); }} />
    </button>
  );
}

/** A photo in the viewer, or a line in its place when it does not load. */
function Slide({ src, alt, locale }: { src: string; alt: string; locale: Locale }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p>{t(copy.missing, locale)}</p> : <PickedPhoto src={src} alt={alt} onFail={() => { setFailed(true); }} />;
}

interface PhotoViewerProps {
  photos: readonly string[];
  /** The one opened. */
  src: string;
  title: string;
  locale: Locale;
  onClose: () => void;
}

/** A day's photos whole, one to a screen: a swipe, the arrows or the arrow keys
 *  turn them. Escape, the close button, a tap beside the photo and Back close it. */
export function PhotoViewer({ photos, src, title, locale, onClose }: PhotoViewerProps) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const strip = useRef<HTMLUListElement | null>(null);
  const [at, setAt] = useState(() => Math.max(0, photos.indexOf(src)));
  // The photo asked for, ahead of the scroll that gets there, so a quick second press counts on.
  const wanted = useRef(at);
  const last = photos.length - 1;
  const turn = useCallback((by: number) => {
    const to = Math.min(last, Math.max(0, wanted.current + by));
    wanted.current = to;
    strip.current?.scrollTo({ left: to * strip.current.clientWidth });
  }, [last]);
  // On the page, not the dialog: an arrow button that goes at the end takes the focus with it.
  useEffect(() => {
    const onKey = (key: KeyboardEvent) => {
      if (key.altKey || key.ctrlKey || key.metaKey || key.shiftKey) return;
      if (key.key !== 'ArrowLeft' && key.key !== 'ArrowRight') return;
      key.preventDefault();
      turn(key.key === 'ArrowRight' ? 1 : -1);
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); };
  }, [turn]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    const from = document.activeElement;
    element.showModal();
    element.querySelector<HTMLElement>('.retk-viewer__close')?.focus();
    strip.current?.scrollTo({ left: wanted.current * strip.current.clientWidth, behavior: 'instant' });
    return () => {
      if (element.open) element.close();
      // As a sheet does: a tap does not focus a button in Safari.
      if (from instanceof HTMLElement && from !== document.body && from.isConnected) from.focus({ preventScroll: true });
      else document.querySelector<HTMLElement>(`[data-photo="${CSS.escape(src)}"]`)?.focus({ preventScroll: true });
    };
  }, [src]);
  return (
    <dialog
      ref={dialog}
      className="retk-viewer"
      aria-label={title}
      onCancel={(cancel) => {
        cancel.preventDefault();
        onClose();
      }}
      onClick={(click) => {
        if (click.target instanceof Element && !click.target.closest('img, button, p')) onClose();
      }}
    >
      <ul
        ref={strip}
        className="retk-viewer__strip"
        onScroll={(scroll) => {
          const { scrollLeft, clientWidth } = scroll.currentTarget;
          if (clientWidth === 0) return;
          const now = Math.round(scrollLeft / clientWidth);
          setAt(now);
          // Settled on a photo, by a swipe or a press.
          if (Math.abs(scrollLeft - now * clientWidth) < 1) wanted.current = now;
        }}
      >
        {photos.map((photo, i) => (
          <li key={photo} aria-hidden={i !== at}>
            <Slide src={photo} alt={photos.length > 1 ? `${title}, ${String(i + 1)}/${String(photos.length)}` : title} locale={locale} />
          </li>
        ))}
      </ul>
      <p className="retk-viewer__title">
        {title}
        {photos.length > 1 ? <span>{at + 1}/{photos.length}</span> : null}
      </p>
      <button type="button" className="retk-viewer__close" aria-label={t(copy.close, locale)} onClick={onClose}>
        <X className="retk-icon" aria-hidden="true" />
      </button>
      {at > 0 ? (
        <button type="button" className="retk-viewer__turn is-before" aria-label={t(copy.before, locale)} onClick={() => { turn(-1); }}>
          <ChevronLeft className="retk-icon" aria-hidden="true" />
        </button>
      ) : null}
      {at < last ? (
        <button type="button" className="retk-viewer__turn is-after" aria-label={t(copy.after, locale)} onClick={() => { turn(1); }}>
          <ChevronRight className="retk-icon" aria-hidden="true" />
        </button>
      ) : null}
    </dialog>
  );
}
