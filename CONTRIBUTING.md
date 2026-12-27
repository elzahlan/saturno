# Contributing to Saturno

Thanks for taking the time. Bug reports, small fixes and well-argued feature requests are all welcome.

## Before you start

- **Bugs**: open an [issue](https://github.com/elzahlan/saturno/issues/new/choose) with your Chrome version and the steps to reproduce. Check the [Limits](README.md#limits) section first; some gaps come from Chrome and cannot be fixed from an extension.
- **Features**: open an issue before writing code, so the idea can be discussed while it is still cheap to change.
- **Security problems**: report them privately, as described in [SECURITY.md](SECURITY.md).

## Setup

You need Node.js 20 or newer and Chrome 155 or newer.

```bash
git clone https://github.com/elzahlan/saturno.git
cd saturno
npm install
npm run watch
```

Then open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick the `dist` folder. `npm run watch` rebuilds the scripts on save; press the reload arrow on the Saturno card to pick up a rebuild. Changes under `static/` and to `src/shared/tokens.css` are copied once at start, so restart the watcher after editing them.

## Checks

Run both before you open a pull request:

```bash
npm run typecheck
npm test
```

`npm test` builds the extension and drives it in headless Chrome for Testing, version 155 or newer. Fetch a build with:

```bash
npx playwright install chromium
```

or point `SATURNO_CHROME` at a Chrome for Testing binary. Regular Chrome will not do, since it ignores `--load-extension`. Set `HEADFUL=1` to watch the run.

The tests press the macOS key map and are run on macOS. Continuous integration runs the typecheck and the build only, so say in your pull request how you tested.

## How the code is laid out

| Path | What lives there |
|---|---|
| `src/background/` | Service worker: action router, split view, tab actions, screenshot stitching |
| `src/content/` | Content script: key listener, link clicks, capture picker, toasts |
| `src/options/` | Settings page logic |
| `src/shared/` | Action list, key handling, settings, message types, design tokens |
| `static/` | Manifest, settings page markup and styles, generated icons |
| `brand/` | Source artwork for the icons |
| `scripts/` | Icon builder, screenshot builder, Chrome for Testing finder |
| `test/e2e.mjs` | End-to-end tests |

## Adding an action

An action is one thing Saturno can do, reachable from both shortcut layers. To add one:

1. Add its id to `ACTION_IDS` and an entry to `ACTIONS` in `src/shared/actions.ts`. Give it a default page key, or `null` to leave it unset.
2. Add a command with the same id to `commands` in `static/manifest.json`. Chrome allows four `suggested_key` entries per extension and all four are taken, so leave the new one without a key.
3. Handle it in the `runAction` switch in `src/background/index.ts`.
4. Update the action counts in `test/e2e.mjs` and add a test for the new behaviour.
5. Add the key to the tables in the README.

The settings page builds its rows from `ACTIONS`, so it needs no change.

## Ground rules

- **No network.** Saturno makes no requests and loads no remote code or fonts. Changes that add either will not be merged.
- **No runtime dependencies.** The extension ships only its own code; `devDependencies` are for building and testing.
- **New permissions need a reason.** If a change needs one, say why in the pull request and add it to the permissions table in the README.
- **Design tokens.** Colours, radii and timings live in `src/shared/tokens.css`. Use a token; add one there if none fits.
- **Keep it small.** One change per pull request, with a description of what it does and how you checked it.

## Releasing (maintainers)

1. Bump `version` in `static/manifest.json` (four numbers) and `package.json` (the first three, since npm allows no more).
2. Move the **Unreleased** notes in `CHANGELOG.md` under the new version and date.
3. Run `npm test`.
4. If the settings page, picker or toast changed, run `npm run screenshots`.
5. If those screenshots changed, run `npm run store-images`.
6. Tag the commit `v<version>` and push the tag.
7. Run `npm run package` and upload `saturno-<version>.zip` to the Chrome Web Store. The listing text is in [docs/store/listing.md](docs/store/listing.md).

## License

By contributing you agree that your work is released under the [MIT License](LICENSE).
