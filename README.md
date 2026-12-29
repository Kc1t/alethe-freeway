# Freeway for Alethe

Free AI models for [OpenCode](https://opencode.ai), turned on with one click in
[Alethe](https://github.com/Kc1t/alethe-agents).

- **One switch.** OpenCode starts on a free model that needs no account and no key.
- **It keeps going.** When a quota ends, a model disappears or a server keeps failing, the task moves
  to the next free model in the same session.
- **Private mode, on by default.** Only models whose provider says it does not train on your code.
- **A list you can trust.** Every source is under Working, Uncertain or No longer free. A robot checks
  the public lists every day.
- **Made for delegation.** Let Claude or Codex plan and OpenCode do the work: workers that Alethe
  starts without naming a model use the free one.

Freeway does not share, resell or store keys. Sources that need a free key are connected in OpenCode
itself, with `/connect`.

## Requirements

- An Alethe version with the `opencode_freeway_*` commands. Older ones show a message asking for an
  update.
- OpenCode 2 or newer.

## How it works

The switch asks Alethe to write one file, `~/.config/opencode/plugin/alethe-freeway.js`. Your
`opencode.json` is not changed, and turning the switch off deletes the file. Turn it off before
uninstalling the plugin.

A `model` in your own `opencode.json` comes first, and paid models are never replaced.

| Capability                  | Why                                               |
| --------------------------- | ------------------------------------------------- |
| `ui.sidebarTab`             | the panel in the right sidebar                    |
| `invoke:opencode_freeway_*` | turning free models on and off, and reading which |
| `invoke:open_in_browser`    | opening the page where a free key is created      |

## Privacy

Your code goes from OpenCode straight to the provider of the model in use. With private mode off,
some of those providers keep what you send and train on it: do not use it with client code. The panel
downloads `catalog.json` from this repository. Inside OpenCode, Freeway downloads the public model
lists of OpenCode and Kilo.

## The model list

[`catalog.json`](catalog.json) is what the panel shows. `scripts/update-catalog.mjs` adds and removes
models from the public lists; people decide the group of a source, the order and what is known about
training. To suggest a source, open an issue with the page that states its free limits.

## Develop

```bash
npm install
npm test           # vitest
npm run catalog    # brings catalog.json up to date
npm run build      # tsc + vite → dist/ (plugin.json, main.js, styles.css)
npm run package    # dist/ → alethe-freeway-<version>.zip and its sha256
```

To try a build, open Preferences → Plugins → **Import plugin** in Alethe and pick `dist/`.

## Release

1. Bump `version` in `package.json` and `plugin.json`.
2. `npm run package`.
3. Attach the zip to a GitHub release.
4. Update the `alethe.freeway` entry in Alethe's `plugins.json` with the version, the asset URL and
   the printed sha256.

## License

AGPL-3.0, the same as Alethe.
