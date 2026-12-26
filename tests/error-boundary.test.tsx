import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import type { BuildMode } from '../src/lib/build-mode';

function Throws(): never {
  throw new Error('a screen broke');
}

function renderBroken(mode: BuildMode): HTMLElement {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement('div');
  document.body.append(container);
  act(() => {
    createRoot(container).render(<ErrorBoundary mode={mode}><Throws /></ErrorBoundary>);
  });
  return container;
}

describe('the error boundary above the app', () => {
  afterEach(() => {
    document.body.replaceChildren();
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('offers a reload and the way to all trips in the atlas, in Estonian with no ?lang', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const container = renderBroken('atlas');
    expect(container.textContent).toContain('Seda lehte ei õnnestunud näidata.');
    expect(container.querySelector('button')?.textContent).toBe('Laadi uuesti');
    const link = container.querySelector('a');
    expect(link?.textContent).toBe('Kõik reisid');
    expect(link?.getAttribute('href')).toBe('/');
  });

  it('offers only a reload on a share site and in the demo, which have no atlas to go back to', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const mode of ['share', 'demo'] as const) {
      const container = renderBroken(mode);
      expect(container.querySelector('button')?.textContent).toBe('Laadi uuesti');
      expect(container.querySelector('a')).toBeNull();
    }
  });

  it('speaks the language the address or the stored choice names', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.history.replaceState({}, '', '/?lang=en');
    const container = renderBroken('atlas');
    expect(container.textContent).toContain('This page could not be shown.');
    expect(container.querySelector('button')?.textContent).toBe('Reload');
    expect(container.querySelector('a')?.textContent).toBe('All trips');
  });

  it('renders its children while nothing throws', () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const container = document.createElement('div');
    document.body.append(container);
    act(() => {
      createRoot(container).render(<ErrorBoundary mode="atlas"><p>fine</p></ErrorBoundary>);
    });
    expect(container.textContent).toBe('fine');
  });
});
