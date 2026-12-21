# Winnow

Chrome extension that suggests which Gmail messages to trash, archive or label.
Architecture and roadmap: [PLAN.md](PLAN.md).

## Requirements

- Node 20+ and pnpm. On Apple Silicon, use an arm64 Node build: `pnpm install` fetches native binaries (rolldown) for the architecture it runs under, and an x64 Node under Rosetta can't load arm64 ones
- Google Chrome, with the profile **signed in to the Gmail account you want to clean**
- The Google Cloud setup from [PLAN.md §8](PLAN.md#8-google-setup-do-this-once-before-phase-0)

## Run it

```sh
pnpm install
pnpm dev        # rebuilds on save into .output/chrome-mv3-dev
```

Load it into Chrome once (it reloads automatically after that, as long as `pnpm dev` runs):

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick the `.output/chrome-mv3-dev` folder.
3. Check that the ID shown is `amjmhcaiakfpnpkepokelbdegdhcecoj`. Google sign-in only works with this ID.
4. Pin Winnow from the puzzle-piece menu, then click its icon to open the side panel.

`pnpm dev` doesn't open a browser by itself. On purpose: Google sign-in needs your own signed-in Chrome profile, not a throwaway one.

For a build that doesn't need the dev server, run `pnpm build` and load `.output/chrome-mv3` instead.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Dev build with auto-reload |
| `pnpm build` | Production build into `.output/chrome-mv3` |
| `pnpm check` | Type check + lint (incl. architecture rules) + tests |
| `pnpm test:watch` | Tests in watch mode |
| `pnpm format` | Prettier |

## Code layout

Feature folders under `src/app/`:

- `core/`: app shell and the composition root (`plugins/app-dependencies.plugin.ts`)
- `<feature>/feature/`: UI (`components/`, `utils/`)
- `<feature>/data-access/`: types, services, stores, adapters
- `shared/`: code that two or more features use

File suffixes say what a file is (`*.utils.ts`, `*.service.ts`, `*.adapter.ts`, `*.store.ts`, …), and ESLint enforces what each kind may import. See [PLAN.md §4.3–4.4](PLAN.md#43-folder-structure).
