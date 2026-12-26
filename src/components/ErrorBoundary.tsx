import { Component, type ReactNode } from 'react';
import { buildMode, type BuildMode } from '@/lib/build-mode';
import { routeLocale, routePath } from '@/lib/trip-helpers';
import type { Locale } from '@/lib/locale';

const WORDS = {
  et: { broken: 'Seda lehte ei õnnestunud näidata.', reload: 'Laadi uuesti', all: 'Kõik reisid' },
  en: { broken: 'This page could not be shown.', reload: 'Reload', all: 'All trips' },
} satisfies Record<Locale, Record<string, string>>;

/** `routeLocale()` reads the address and the stored choice; a throwing storage must not break the page that reports a break. */
function safeLocale(): Locale {
  try {
    return routeLocale();
  } catch {
    return 'et';
  }
}

interface Props {
  children: ReactNode;
  /** The build the page belongs to; only the atlas has a home to go back to. */
  mode?: BuildMode;
}

/**
 * Above `App`, so a render error anywhere leaves a way back instead of a blank window: an
 * installed app has no browser bar. Its language comes from the address and the stored choice,
 * because `App`'s effect that sets the language never runs when the first render throws. It
 * catches render errors only (ARCHITECTURE.md, Installed app).
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const words = WORDS[safeLocale()];
    const home = (this.props.mode ?? buildMode) === 'atlas';
    return (
      <main className="broken" role="alert">
        <p className="broken__words">{words.broken}</p>
        <div className="broken__actions">
          <button type="button" className="broken__btn" onClick={() => { window.location.reload(); }}>
            {words.reload}
          </button>
          {home ? <a className="broken__btn" href={routePath('')}>{words.all}</a> : null}
        </div>
      </main>
    );
  }
}
