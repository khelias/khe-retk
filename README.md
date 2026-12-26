# khe-retk

[![CI](https://github.com/khelias/khe-retk/actions/workflows/ci.yml/badge.svg)](https://github.com/khelias/khe-retk/actions/workflows/ci.yml)

**retk** ("trip" in Estonian), a trip atlas for a family: a shelf of trip covers, and behind each
the days, the map, the bookings to pay and the paper plan for the car, then the look-back once the
trip is over. A made-up family's trips are live at [khe.ee/trips](https://khe.ee/trips/).

[![The shelf of trip covers at khe.ee/trips](docs/screenshot.jpg)](https://khe.ee/trips/)

## How it works

The trips are written in [TREK](https://github.com/liketrek/TREK), a ready-made open source
planner, and this app only reads them: a small server in `server/` asks TREK, removes what no
browser should see, adds measured weather and driven roads, and hands the page one document.
[docs/trek.md](docs/trek.md) says how a trip is written so the page understands it.

On a phone a trip opens on today, with what is on now and what comes next; on a computer the plan
stands beside its map. Every link, rule and bed is written once and reaches the days that need it.
The atlas installs as an app and reads every trip without a network.

Every trip in this repo is invented. Real ones live in a folder of their own outside it, which a
private repo holds and builds this code with
([estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md)).

## Run it

Needs Node.js (the version in `.nvmrc`) and npm.

```bash
npm ci
ATLAS_FIXTURE=1 npm run dev    # invented trips at http://127.0.0.1:5173
npm test
npm run demo:build             # the site at khe.ee/trips, into output/demo/site
```

Estonian is the default; append `?lang=en` for English. Every other command is in
[AGENTS.md](AGENTS.md).

## Where it runs

The demo is served at [khe.ee/trips](https://khe.ee/trips/) by
[khe-homelab](https://github.com/khelias/khe-homelab). The family's own atlas is built from this
code by the private repo and runs behind a login.

## More

- [ARCHITECTURE.md](ARCHITECTURE.md) - page design, map, data model, print, share and demo builds
- [DESIGN.md](DESIGN.md) - the design system: palette, type, shapes, rules
- [docs/decisions/](docs/decisions/) - the decisions that shape the app
- [AGENTS.md](AGENTS.md) - commands, layout and rules for working on the code

## Licence

The code is under the [MIT licence](LICENSE). The demo's photos are not: each has its own author
and licence, listed in [content/demo/photos.json](content/demo/photos.json) and on the page.
