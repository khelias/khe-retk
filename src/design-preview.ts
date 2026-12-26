// The design preview (`/design-preview.html`, dev server only). It reads the
// tokens from the stylesheets themselves, so it cannot drift from styles.css
// or retk.css, and renders the app's own classes rather than copies of them.
import './styles.css';
import './retk/retk.css';

type Theme = 'light' | 'dark';

/** The style rules whose selector is exactly `selector`, in every sheet. */
function rulesFor(selector: string): CSSStyleRule[] {
  const found: CSSStyleRule[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule && rule.selectorText === selector) found.push(rule);
      else if (rule instanceof CSSGroupingRule) walk(rule.cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a cross-origin sheet cannot be read, and holds no app tokens
    }
    walk(rules);
  }
  return found;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const host = document.getElementById('preview');
if (!host) throw new Error('Missing #preview element in design-preview.html');
const page: HTMLElement = host;

page.innerHTML = `
  <header class="site-header">
    <div class="site-header__inner">
      <a href="/" class="site-header__brand brand-mark" aria-label="KHE.ee">
        <svg class="site-header__mark" viewBox="0 0 160 160" aria-hidden="true" focusable="false"><path class="site-header__mark-left" d="M80 149.5A3.5 3.5 0 0 1 78.25 149.03L21.05 116.03A3.5 3.5 0 0 1 19.3 113L19.3 47A3.5 3.5 0 0 1 19.77 45.25L140.23 45.25Z"></path><path class="site-header__mark-right" d="M80 80L140.23 45.25A3.5 3.5 0 0 1 140.7 47L140.7 113A3.5 3.5 0 0 1 138.95 116.03L81.75 149.03A3.5 3.5 0 0 1 80 149.5Z"></path><path class="site-header__mark-top" d="M80 80L19.77 45.25A3.5 3.5 0 0 1 21.05 43.97L78.25 10.97A3.5 3.5 0 0 1 81.75 10.97L138.95 43.97A3.5 3.5 0 0 1 140.23 45.25Z"></path><path class="site-header__mark-letter" d="M.3 .24V.76M.7 .24L.33 .5L.7 .76" transform="matrix(57.16 -33 57.16 33 22.84 47)"></path><path class="site-header__mark-letter" d="M.3 .24V.76M.7 .24V.76M.3 .5H.7" transform="matrix(57.16 33 0 66 22.84 47)"></path><path class="site-header__mark-letter" d="M.32 .24V.76M.32 .24H.7M.32 .5H.62M.32 .76H.7" transform="matrix(57.16 -33 0 66 80 80)"></path></svg>
        <span class="site-header__brand-text"><span>KHE</span><span class="brand-mark__suffix">.ee</span></span>
      </a>
      <div class="site-header__context">
        <span>Trips</span>
        <strong>Design preview</strong>
      </div>
      <div class="site-header__actions">
        <div class="language-switcher" role="group" aria-label="Theme">
          <button type="button" data-theme-option="light">Light</button>
          <button type="button" data-theme-option="dark">Dark</button>
        </div>
      </div>
    </div>
  </header>
  <section class="trip-hero trip-hero--art">
    <div class="trip-hero__content">
      <p class="trip-hero__status">Display · the trip hero title</p>
      <h1>Fjord country, one day at a time</h1>
      <p class="trip-hero__lede">Serif, 600, clamp(2.3rem, 5.6vw, 4rem), on the deep ground.</p>
    </div>
  </section>
  <main class="trip-content">
    <section class="section">
      <h2 class="section__title">Tokens</h2>
      <p class="dp-note">Every custom property of the <code>:root</code> rule in <code>src/styles.css</code>, read live for the current theme.</p>
      <div data-tokens></div>
    </section>
    <section class="section">
      <h2 class="section__title">Type</h2>
      <div class="dp-specimen">
        <p class="dp-caption">Heading: the section title above, serif 600, up to 2rem.</p>
        <p class="dp-serif">Serif is for what you read: day titles, lodging names, prices.</p>
      </div>
      <div class="dp-specimen">
        <p class="dp-caption">Body: sans, 16px / 1.6.</p>
        <p class="dp-body">Sans is for what you look up. Leave Loen before nine to reach the glacier while the light is low, then drive on to the lodge; check-in opens at four.</p>
      </div>
      <div class="dp-specimen">
        <p class="dp-caption">Label: what names a thing rather than says it. Sans 500, 0.8125rem, sentence case, muted.</p>
        <p class="eyebrow">Upcoming · 7 nights</p>
      </div>
    </section>
    <section class="section">
      <h2 class="section__title">Components</h2>
      <div class="dp-specimen">
        <p class="dp-caption">Link</p>
        <p class="dp-body">The park page has the <a class="lnk" href="#">current road closures</a> and the shuttle times.</p>
      </div>
      <div class="dp-specimen">
        <p class="dp-caption">Map actions: one primary per group</p>
        <div class="mapday__actions">
          <a class="mapaction mapaction--primary" href="#">Open the day in Google Maps</a>
          <a class="mapaction" href="#">Download KML</a>
        </div>
      </div>
      <div class="dp-specimen">
        <p class="dp-caption">Focus ring: focused on load; press Tab to move it.</p>
        <button type="button" class="mapaction" data-focus-sample>Focusable button</button>
      </div>
      <div class="dp-specimen">
        <p class="dp-caption">A list separated by hairlines, not cards</p>
        <ul class="reslinks">
          <li class="reslink"><a href="#"><span class="reslink__kind">Tickets</span><span class="reslink__label">Flåm Railway</span></a><p class="reslink__detail">Timed entry, book two weeks ahead.</p></li>
          <li class="reslink"><a href="#"><span class="reslink__kind">Official</span><span class="reslink__label">Norwegian Glacier Museum</span></a></li>
          <li class="reslink"><a href="#"><span class="reslink__kind">Info</span><span class="reslink__label">Scenic drive guide</span></a><p class="reslink__deadline">Road closed after the first snow.</p></li>
        </ul>
      </div>
    </section>
    <section class="section">
      <h2 class="section__title">Retk, the atlas's trip page</h2>
      <p class="dp-note">Every custom property of the <code>.retk</code> rule in <code>src/retk/retk.css</code>, read live on the sample below; the trip colour is the default one.</p>
      <div class="retk dp-retk">
        <div data-retk-tokens></div>
        <div class="dp-retk__sample">
          <h3 class="retk-dayview__title">Rovaniemi → Levi</h3>
          <span class="retk-chip">Õhtusöök: köök suvilas</span>
          <a class="retk-button retk-button--primary" href="#">Navigeeri</a>
          <a class="retk-button" href="#">Piletid</a>
        </div>
      </div>
    </section>
  </main>
`;

const values: { name: string; node: HTMLElement; scope: Element }[] = [];

/** Lists the custom properties of the one rule for `selector` that declares
 *  any, their values read on `scope`. */
function listTokens(host: HTMLElement, selector: string, scope: Element) {
  const rules = rulesFor(selector).filter((rule) => Array.from(rule.style).some((name) => name.startsWith('--')));
  if (rules.length !== 1) {
    host.replaceChildren(
      element('p', 'dp-error', `Expected exactly one ${selector} rule with tokens in the stylesheets, found ${String(rules.length)}.`),
    );
    return;
  }
  const list = element('ul', 'dp-tokens');
  const computed = getComputedStyle(scope);
  for (const property of Array.from(rules[0]!.style).filter((name) => name.startsWith('--'))) {
    const name = property.slice(2);
    const isColour = CSS.supports('color', computed.getPropertyValue(property).trim());
    const row = element('li', isColour ? 'dp-token dp-token--color' : 'dp-token dp-token--text');
    row.dataset.token = name;
    if (isColour) {
      const swatch = element('span', 'dp-token__swatch');
      swatch.style.background = `var(${property})`;
      row.append(swatch);
    }
    const value = element('code', 'dp-token__value');
    row.append(element('code', 'dp-token__name', property), value);
    values.push({ name: property, node: value, scope });
    list.append(row);
  }
  host.replaceChildren(list);
}

listTokens(page.querySelector<HTMLElement>('[data-tokens]')!, ':root', document.documentElement);
const retk = page.querySelector<HTMLElement>('.dp-retk')!;
listTokens(retk.querySelector<HTMLElement>('[data-retk-tokens]')!, '.retk', retk);

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  for (const button of page.querySelectorAll<HTMLButtonElement>('[data-theme-option]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeOption === theme));
  }
  for (const { name, node, scope } of values) node.textContent = getComputedStyle(scope).getPropertyValue(name).trim();
}

for (const button of page.querySelectorAll<HTMLButtonElement>('[data-theme-option]')) {
  button.addEventListener('click', () => {
    applyTheme(button.dataset.themeOption === 'dark' ? 'dark' : 'light');
  });
}

applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
page.querySelector<HTMLButtonElement>('[data-focus-sample]')?.focus({ preventScroll: true, focusVisible: true });
