# ADR-014: The installed atlas opens the saved trips without an Access sign-in and sets its installed view itself

- **Status:** Accepted (2026-12-16; amended 2026-12-16: TREK's trips from the last read; 2026-12-19: the editor is gone)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md), [estate ADR-041](https://github.com/khelias/khe-architecture/blob/main/decisions/041-installed-apps-stay-on-their-paths-with-a-worker-each.md) (points 7 and 8 were recorded there first), [estate ADR-022](https://github.com/khelias/khe-architecture/blob/main/decisions/022-home-route-for-access-only-apps.md), [estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) (the product view and its footer link)

## Context

The atlas installs as retk under the estate's rules for installed
apps (estate ADR-041). It sits behind Cloudflare Access (estate ADR-022).
Access can refuse a device on the road, for an expired session among other things, which is when a trip is needed most.

An installed product page shows the product view, set before first paint by
a script from `@khelias/ui`, and a footer link back to khe.ee (estate
ADR-035). That script rejects the root path the atlas lives on, and the
atlas has no footer.

## Decision

1. **The saved trips open without an Access sign-in.** The installed app
   keeps a full copy of all trips on each device: the bundled ones in its
   precache, TREK's from its last read of the reader
   ([ADR-019](019-trips-are-read-from-trek.md)). When a navigation gets an
   Access redirect or block and a saved shell exists, the worker answers
   with the shell, and the app offers a sign-in link that goes to the
   network. Only a device that has signed in once holds the copy.
2. **The atlas sets its installed view with a small script of its own**, in
   the private build only, and has no footer link. This deviates from the
   product view's shared script and footer link. The atlas is moving to its
   own header on every page (estate ADR-035 point 15): the script stays
   while a page of the atlas still carries the family header, and goes with
   the last of them.

How the worker tells a refusal apart and what the sign-in link does is in
[ARCHITECTURE.md](../../ARCHITECTURE.md#installed-app) "Installed app".

## Alternatives considered

- **Asking Access first and showing nothing when it refuses:** the safest
  for the data, but the atlas would fail on the road, where it is used.

## Consequences

- Whoever can unlock an installed device can read every trip on it without
  signing in. We accept this for a family's own devices.
- An installed window has no rooms menu; every atlas page has its own way
  back to the shelf (the editor that needed a link of its own went on
  2026-12-19).
