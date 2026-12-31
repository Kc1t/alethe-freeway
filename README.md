# Freeway for Alethe

Free AI models for [OpenCode](https://opencode.ai), turned on with one click in
[Alethe](https://github.com/Kc1t/alethe-agents).

- **One switch.** OpenCode starts on a free model that needs no account and no key.
- **It keeps going.** When a quota ends, or a model disappears, keeps failing, takes too long or cannot
  use tools, the task moves to the next free model in the same session.
- **A combo to start with.** The panel opens on your combos. The recommended one has the easiest
  models, in order; the panel says which of them still need a free key, and takes it right there.
- **Your own combos.** Save lists of any models in the order you want, each with its own private mode
  and its own limit for how long a model may take to start. A model without a key is skipped, never
  called, until you set the key up. Drag a model to change its place, or use the arrow keys. Pick a
  combo or a single model, in the panel or in the model menu of OpenCode, where a combo created as
  "My combo" is `freeway/my-combo`.
- **Community combos.** **New combo** lists what other people use: look inside, copy with one click and
  change what you want. The share icon of a combo sends yours.
- **Private mode, on by default.** Only models whose provider says it does not train on your code.
- **Everything in one window.** Your combos and every model of every provider, with its context size,
  whether it sees images and what happens to your code.
- **A list you can trust.** Providers that are uncertain or no longer free are listed apart, each with
  the reason. A robot checks the public lists every day.
- **Made for delegation.** Let Claude or Codex plan and OpenCode do the work: workers that Alethe
  starts without naming a model use the free one, and the planner sees which combo and model that is.
  A chat with OpenCode can plan too.

Freeway does not share, resell or store keys. For a provider that needs a free key, such as NVIDIA,
click **Set up key** and paste it: it goes straight to OpenCode, which keeps it on your computer.

## Requirements

- An Alethe version with the `opencode_freeway_*` commands and the plugin components `Button`,
  `Input`, `Modal` and `Switch`. Older ones show a message asking for an update.
- OpenCode 2 or newer. When it is missing or older, the panel has a button that installs or updates it
  in Alethe's own window, where you see the command first. In an Alethe without the component
  `AgentInstallButton`, the button opens the page of OpenCode.

## How it works

The switch asks Alethe to write one file, `~/.config/opencode/plugin/alethe-freeway.js`. Your
`opencode.json` is not changed, and turning the switch off deletes the file. Turn it off before
uninstalling the plugin.

A `model` in your own `opencode.json` comes first, and paid models are never replaced.

| Capability                  | Why                                                               |
| --------------------------- | ----------------------------------------------------------------- |
| `ui.sidebarTab`             | the panel in the right sidebar                                    |
| `ui.modal`                  | the window with the combos, every provider and every model        |
| `invoke:opencode_freeway_*` | turning free models on and off, and saving a free key in OpenCode |
| `invoke:open_in_browser`    | opening the page that creates a free key or sends a combo         |

## Privacy

Your code goes from OpenCode straight to the provider of the model in use. With private mode off,
some of those providers keep what you send and train on it: do not use it with client code. The panel
downloads `catalog.json` and `combos.json` from this repository. Inside OpenCode, Freeway downloads the
public model lists of OpenCode and Kilo. Sharing sends nothing by itself: it opens GitHub with the
name, the description and the models of the combo, never a key, and you confirm there.

## The model list

[`catalog.json`](catalog.json) is what the panel shows. `scripts/update-catalog.mjs` adds and removes
models from the public lists; people decide the group of a provider, the order and what is known about
training. The panel lists the models with a `testedAt`, the day when one did a small coding task with
tools in OpenCode. A search also finds the others, marked as not tested. To suggest a provider, open an
issue with the page that states its free limits.

## Community combos

[`combos.json`](combos.json) is the list under **New combo**. To add yours, open it in Freeway and use
the share icon. GitHub opens a new issue with everything filled in:

```json
{
  "name": "Client work",
  "about": "What it is good for, in up to 100 characters",
  "models": ["opencode/deepseek-v4.1-flash-free", "opencode/hy4-flash-free"]
}
```

`scripts/add-combo.mjs` checks it and answers there. Nothing goes in by itself: a maintainer adds the
`approved` label, and the robot puts the combo in the list, signed with the GitHub name of its author,
and closes the issue. Freeway shows it within an hour. Sharing a combo again under the same name
changes it.

A copy keeps the private mode of whoever copies it, and Freeway only ever calls free models, so a
shared combo cannot make anyone pay.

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

AGPL-3.0, the same as Alethe. The logos belong to their owners; [src/logos](src/logos/README.md) says
where each one came from.
