import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

/** Renders `node` into a fresh container on the page and waits for it,
 *  lazy imports included. */
export async function render(node: ReactNode): Promise<HTMLElement> {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement('div');
  document.body.append(container);
  // eslint-disable-next-line @typescript-eslint/require-await -- an async act flushes what suspends
  await act(async () => {
    createRoot(container).render(node);
  });
  return container;
}
