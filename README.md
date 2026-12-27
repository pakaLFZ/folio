<p align="center"><img src="docs/images/icon.png" width="96" alt="The folio icon"></p>

# folio

Slides you and your AI agent make together, out as PDF and editable PPTX.

![The folio editor: a box drawn around one point of a plot, and beside it the question and the agent's answer](docs/images/app.png)

A new folio opens empty, and this is where you start:

![An empty folio with New deck and New folder](docs/images/empty.png)

## Install

| Your computer | Do this |
|---|---|
| Mac (Apple silicon, macOS 13 or later) | Open `folio_<version>_macos_arm64.dmg` from the [latest release](https://github.com/pakaLFZ/folio/releases/latest) and drag folio to Applications. It is signed and checked by Apple. |
| Windows 10 and 11 (x64) | Save `folio-<version>-windows-portable.exe` anywhere and open it: portable, nothing to install. The first start unpacks it, which takes some seconds. It is not signed, so Windows may warn at first: choose More info, then Run anyway. |
| The command line, with Node 20 or later | `npm install -g https://github.com/pakaLFZ/folio/releases/latest/download/folio.tgz`, then `folio` |

With pip, take `folio_deck-<version>-py3-none-any.whl` from the latest release; `pip install folio-deck` alone brings the earlier 0.1.4 from PyPI. The first PDF, PPTX or screenshot downloads a browser of about 150 MB, once.

## Use it with your agent

1. Tell your agent: use folio, run `folio skill` first. The guide comes with the command, so there is no skill to install. The app puts the command in place when it opens, as `~/.local/bin/folio` on a Mac and in `%LOCALAPPDATA%\Microsoft\WindowsApps` on Windows, and leaves a `folio` of your own alone. "Copy a line for your agent" (the folio menu on a Mac, Settings on Windows) gives the line with the path your agent needs.
2. Ask it for a deck. You see each slide as it is written.
3. Choose Region (R), drag a box on the slide or click a part of it, and say what should change. The agent changes the slide itself and answers in the thread.

## What it does

| | |
|---|---|
| Edits live | Slides are JSON files filled into template packs; every change shows at once, yours and the agent's. |
| Says when text does not fit | Text never shrinks. A slot that is too full gets a warning, so slides stay readable. |
| Draws your figures | Plot scripts run for a slot and draw at its size. |
| Goes out | PDF, and PPTX you can edit in PowerPoint. A PowerPoint template becomes a pack. |
| Copies to and from other programs | canvae, PowerPoint, Word and Excel, with the source of each picture. |
| Works without a connection | Comments and moves wait on your disk until the link is back. The window says why a device is away and offers Reconnect and Change device. |
| Reaches your servers | Pick a host from your ssh settings in the device list. folio sets itself up there after one question. |

Every command, and folio from a clone: [develop](docs/develop.md). Make a template: [pack guide](docs/pack-guide.md). Every warning: [warnings](docs/warnings.md).

## Your files

Decks are plain folders in `~/Documents/folio/decks`. Each figure keeps the script that drew it and the sha256 of its data, so a slide can be traced to its source and says when the data has changed since.

## Build from source

```sh
git clone https://github.com/pakaLFZ/folio && cd folio
corepack enable && pnpm install && pnpm build:web
node packages/cli/bin/folio.mjs doctor
node packages/cli/bin/folio.mjs serve .            # open http://localhost:4310
```

What each system needs first, and the checks: [develop](docs/develop.md).

## Licence

[Apache-2.0](LICENSE).

Part of [adnotae](https://fuzhili.me/adnotae/), apps you share with your agent: [paperbank](https://github.com/pakaLFZ/paperbank) (read papers), [canvae](https://github.com/pakaLFZ/canvae) (spread out your data) and [narro](https://github.com/pakaLFZ/narro) (make videos).
