# Winnow: Architecture Plan (draft v0.3, 2026-12-21)

Winnow is a Chrome extension that scans a Gmail inbox and suggests what to trash, archive or label. It's a personal tool for now, but built with clean seams so it can go public without a rewrite.

---

## 1. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Name | **Winnow** |
| 2 | UI | **Vue 3.5**, Composition API, `<script setup lang="ts">` |
| 3 | Scope | **Personal tool**, architecture ready to go public (see §6) |
| 4 | Browser | **Chrome first**. Other browsers only need a new auth adapter (§6) |
| 5 | AI model | **Claude Sonnet 5.5** (`claude-sonnet-5-5`), user brings their own API key |
| 6 | Data sent to AI | **Sender, subject, Gmail's preview snippet, and the names of your labels.** Never the message body |
| 7 | Code organization | **Feature folders:** `app/core`, `app/<feature>/{feature,data-access}`, `app/shared`, each split into kind folders (`components/`, `store/`, `services/`, …). YAGNI: a folder exists only when it has code in it |
| 8 | File naming | **The suffix says what a file is:** `sender-grouping.utils.ts`, `triage.service.ts`, `gmail-mailbox.adapter.ts`. Vue components need none (see §4.4) |

---

## 2. Guiding principles

1. **YAGNI.** Build only what the current phase needs. Seams (interfaces) go only where a second implementation is already on the roadmap: mail provider, AI provider, auth. No speculative abstractions.
2. **Plain files stay pure.** `*.types.ts`, `*.utils.ts`, `*.constants.ts`, `*.errors.ts` and `*.service.ts` import no Vue, no `chrome.*`, no SDKs. That makes them unit-testable with fakes, and they could move to a server unchanged.
3. **Thin edges.** WXT entrypoints and Vue components only wire things together and render. Logic lives in services and utils.
4. **Safe by default.** Trash instead of delete, the AI only suggests, the user confirms, and every applied batch can be undone.

---

## 3. Ubiquitous language

These names are used everywhere: code, UI, conversations.

| Term | Meaning |
|---|---|
| **Message** | One email as metadata: sender, subject, snippet, date, labels, flags. We never fetch bodies |
| **Sender** | Email address + domain. The main unit for grouping |
| **Label** | An existing Gmail label, user-made or system (`INBOX`, `CATEGORY_PROMOTIONS`, …) |
| **Scan** | One run: select candidate messages → produce suggestions |
| **Rule** | A deterministic condition → action. Either built in ("old unread promotions → trash") or made by the user |
| **Suggestion** | A proposed action for one message, with a reason and a source (`rule` or `ai`) |
| **Action** | `trash` · `archive` · `label` (adds the label and archives, like Gmail's "Move to") · `keep` (changes nothing, takes the message off the review list) |
| **Decision** | The user's final verdict on a suggestion (accepted, changed or rejected) |
| **Undo entry** | The inverse of one applied batch |

---

## 4. Architecture

### 4.1 Runtime

```
┌──────────────────── Chrome extension (MV3) ─────────────────────┐
│                                                                 │
│  Side panel (Vue app) ── runs the use cases directly            │
│    ├─ Review view                                               │
│    └─ Settings view                                             │
│                                                                 │
│  Background service worker ── minimal: opens the side panel     │
│                                                                 │
│  chrome.storage.local (settings)   IndexedDB/Dexie (history)    │
└──────────────┬──────────────────────────────────┬───────────────┘
               │ OAuth token (chrome.identity)    │ user's API key
               ▼                                  ▼
        Gmail REST API                  Anthropic Messages API
```

**Change from v0.1: the use cases run in the side panel, not in the service worker.**
- Extension pages already have `chrome.identity`, storage, IndexedDB and permission to call the needed hosts. So the MVP needs no messaging layer between the UI and the worker, and doesn't have to deal with the worker being shut down when idle.
- If the panel is closed mid-scan, the scan just stops. Applying actions works in small batches that are safe to repeat.
- Scheduled scans (Phase 3) will call the **same** use cases from `background.ts`. No rewrite needed, because application code is independent of where it runs.

There's no options page and no popup. Settings is a view inside the side panel.

### 4.2 Features (bounded contexts)

| Feature | Type | Owns |
|---|---|---|
| **mailbox** | Supporting | Reading messages and labels, applying changes. Hides Gmail behind a `Mailbox` port |
| **triage** | **Core** | Rules, suggestions, decisions, undo. Defines the `Classifier` port (AI) |
| **settings** | Generic | API key, preferences |

The dependency direction is `triage → mailbox`. Mailbox knows nothing about triage, and has no UI of its own. Settings is read only by the composition root, which passes values into adapters, so there's no feature-to-feature coupling to settings.

### 4.3 Folder structure

```
winnow/
├─ wxt.config.ts                       # manifest: permissions, oauth2, key
└─ src/
   ├─ entrypoints/                     # WXT entrypoints: thin, no logic
   │  ├─ background.ts                 # side panel opens on toolbar click
   │  └─ sidepanel/{index.html, main.ts}   # createApp(App).use(appDependencies)
   │
   └─ app/
      ├─ core/                         # app-wide shell; the only place that wires adapters in
      │  ├─ components/App.vue         # switches between views (Review; Settings from Phase 2)
      │  ├─ plugins/app-dependencies.plugin.ts   # composition root: builds adapters → services → stores
      │  └─ styles/app.css             # Tailwind + .btn classes
      │
      ├─ mailbox/                      # no UI, so no feature/ folder
      │  └─ data-access/
      │     ├─ adapters/               # gmail-mailbox.adapter, gmail-api.client, gmail-api.mappers,
      │     │                          # quota.limiter, chrome-identity-token.adapter,
      │     │                          # mailbox.database + message-cache.repository (Dexie)
      │     ├─ constants/              # system-labels.constants (INBOX, UNREAD, CATEGORY_*)
      │     ├─ errors/                 # mailbox.errors (MailboxNotConnectedError)
      │     ├─ types/                  # mailbox.types (Message, Label, Sender, Mailbox port), access-token.types
      │     ├─ utils/                  # sender-parsing.utils
      │     └─ index.ts                # public API: the only import path for other features
      │
      ├─ triage/
      │  ├─ feature/                   # UI
      │  │  ├─ components/             # ReviewView, SenderGroupCard, ActionButtons, ScanForm, …
      │  │  └─ utils/                  # action-display.utils, date-formatting.utils
      │  └─ data-access/
      │     ├─ adapters/               # triage.database (Dexie), undo-log.repository, decision-log.repository
      │     ├─ constants/              # built-in-rules.constants
      │     ├─ services/               # triage.service: scan, apply, undo (the use cases)
      │     ├─ store/                  # triage.store: reactive state for the review screen
      │     ├─ testing/                # in-memory.fakes for tests
      │     ├─ types/                  # triage.types (Action, Rule, Suggestion, Decision, UndoEntry, ports)
      │     └─ utils/                  # rule-evaluation, sender-grouping, action-grouping,
      │                                # mailbox-change-planning, decision-summary
      │
      ├─ settings/                     # Phase 2, when the API key arrives
      └─ shared/                       # only code that 2 or more features use, same kind folders
```

- **`feature/`** holds what renders: components, and the utils and constants only the UI uses.
- **`data-access/`** holds data and the logic around it: types, services, stores, adapters.
- Kind folders are flat: no folders inside `components/`, `utils/`, etc.
- `settings/` and `shared/` don't exist yet. Each feature store has a typed `InjectionKey`, which `app-dependencies.plugin.ts` provides. That way features never import from `core/`.
- Tests sit next to the code as `<name>.test.ts`.

### 4.4 File kinds and import rules

The suffix says what a file is. The lint rules key off it.

| Suffix | What it is | May import | Never imports |
|---|---|---|---|
| `.types.ts` | types and ports (interfaces) | other plain files | Vue, `chrome.*`, SDKs, adapters, stores, components |
| `.utils.ts` | pure functions | ″ | ″ |
| `.constants.ts` | fixed data, e.g. built-in rules | ″ | ″ |
| `.errors.ts` | error classes | ″ | ″ |
| `.service.ts` | use cases, orchestrating ports | ″ | ″ |
| `.adapter.ts`, `.client.ts`, `.mappers.ts`, `.repository.ts`, `.database.ts` (in `adapters/`) | port implementations: Gmail, Chrome, IndexedDB | SDKs, `chrome.*`, plain files | stores, components, services |
| `.store.ts` | Vue reactive state + its `InjectionKey` | Vue, services (as types), plain files | adapters |
| `.plugin.ts` | Vue plugin (composition root) | everything | — |
| `.vue` | components (no suffix needed) | stores, plain files, other components | adapters |
| `.fakes.ts` (in `testing/`) | test doubles | anything | — |
| `.test.ts` | tests | anything | — |

Across features:
- a feature imports another feature only through its public API, `@/app/<feature>/data-access` (its `index.ts`). Never its internals;
- relative imports stay inside the feature (never more than `../../`);
- features never import `core/`. `shared/` never imports features;
- only `core/` and `entrypoints/` wire adapters in. They may import anything.

**Enforcement:** all of the above is in [eslint.config.js](eslint.config.js), using `no-restricted-imports` plus `no-restricted-globals` (`chrome`/`browser` only in `adapters/` and `core/`). WXT auto-imports are turned off (`imports: false`), so every dependency is a visible import that the linter can check.

Dependency injection is manual: `app-dependencies.plugin.ts` constructs everything and Vue `provide`/`inject` hands it to the UI. No DI library.

### 4.5 Use cases (`TriageService`)

```
scanInbox({ filter, limit })
  mailbox.listMessages("in:inbox -is:starred (<filter>)", limit)   → Message[] (metadata + snippet)
  rules → first match wins                                           → ReviewItem[] (message + suggestion?)
  the store groups them by sender

scanSender(sender)                         → the same, for "from:(<address>)", up to 1,000 messages

applyDecisions(decisions)
  planMailboxChanges(decisions)            → apply + exact revert (only what this batch changed)
  undoLog.push(entry)                      → recorded first, so a half-applied batch can still be undone
  mailbox.trash / modifyLabels             (archive = remove INBOX; label = add label + remove INBOX)
  decisionLog.append(records)              → feeds learning in Phase 3

undoLast()
  undoLog.latest() → mailbox applies entry.revert → remove entry and its decisions
```

Phase 2 adds `classifier.classify(undecided, labels)` to `scanInbox`, for messages no rule matched.

### 4.6 Ports

These are the only interfaces in the project. Each one has a second implementation on the roadmap.

```ts
// mailbox/data-access/types/mailbox.types.ts
interface Mailbox {
  connect(): Promise<void>;
  getAccount(): Promise<Account>;
  listLabels(): Promise<Label[]>;
  listMessages(query: string, limit: number, onProgress?: (p: ListProgress) => void): Promise<Message[]>;
  trash(ids: MessageId[]): Promise<void>;
  untrash(ids: MessageId[]): Promise<void>;
  modifyLabels(ids: MessageId[], changes: { add?: LabelId[]; remove?: LabelId[] }): Promise<void>;
}

// triage/data-access/types/triage.types.ts (Phase 2)
interface Classifier {
  classify(messages: Message[], labels: Label[]): Promise<Suggestion[]>;
}
```

`DecisionLog` and `UndoLog` are small repository ports, so the Dexie implementation can be replaced by a server-backed one later. `AccessTokenProvider` (mailbox) is the seam for other browsers. `MessageCache` (mailbox) keeps metadata on the device; an Outlook adapter would sync it with its own change cursor.

### 4.7 Gmail adapter

- **Candidates:** `messages.list` with a Gmail query (e.g. `in:inbox older_than:30d`), paginated.
- **Metadata:** `messages.get` with `format=metadata` and `metadataHeaders=From,Subject,List-Unsubscribe`, with 4 requests in flight at once. The snippet comes with this response, and the date comes from `internalDate`. `List-Unsubscribe` only sets `isMailingList` for now; Phase 3 reads its value for one-click unsubscribe. Gmail's multipart batch endpoint wouldn't help: Google counts each call inside a batch against the quota.
- **Changes:** everything goes through `batchModify` (up to 1,000 IDs, 50 units per call). Archive removes `INBOX`; move to label adds the label and removes `INBOX`. **Trash adds `TRASH` and removes `INBOX`**, which Gmail's labels guide allows (`TRASH` "can be manually applied: yes"). That costs 50 units per 1,000 messages, where `messages.trash` would cost 20 per message. Untrash removes `TRASH`; undo then adds `INBOX` back.
- **Quota:** Gmail allows **6,000 units per user per minute**, and per-user limits can't be raised ([quota page](https://developers.google.com/workspace/gmail/api/reference/quota)). Costs: `messages.get` 20, `messages.list` 5, `batchModify` 50 (for up to 1,000 messages), `history.list` 2 (and `messages.trash` 20, which Winnow doesn't use). So reading is the expensive part: about 300 messages a minute at most.
- **Pacing:** `GmailApiClient` charges every call its cost against a token bucket (`quota.limiter.ts`): 4,800 units a minute, bursts up to 600. That is at most 5,400 in any minute, under Google's 6,000, and about 240 messages read per minute. Numbers live in `gmail-quota.constants.ts`.
- **Rate limits:** if Gmail still answers 429, a 403 `rateLimitExceeded`/`userRateLimitExceeded`, or a 5xx, the client retries with truncated exponential backoff: 1 s doubling to 32 s, plus jitter, 6 retries (about a minute). It honors `Retry-After`, and on a rate limit pauses all requests, not just the failed one. Every call is idempotent, so retries are safe.
- **Metadata cache:** every message read is kept in IndexedDB (`winnow-mailbox` database). Sender, subject, snippet and date never change, so only labels need syncing. Before each listing, `history.list` (2 units per page) brings the cache up to date from the last `historyId`, applying label changes and deletions. That includes Winnow's own trash/archive/label changes. Then only IDs not in the cache are read (20 units each). A rescan of 1,000 known messages costs about 15 units instead of 20,000.
  - **Starting over:** the cache is cleared and refilled when Gmail no longer keeps history that old (404; Google promises about a week), or when `MESSAGE_FORMAT_VERSION` changes. Bump that constant whenever `METADATA_HEADERS` or `toMessage` change.
  - **Order:** the sync cursor comes from `users.getProfile` before the first read. Changes made while the cache fills up are replayed on the next sync, which is harmless: adding or removing a label twice is a no-op.
  - **No pruning yet:** messages that leave the inbox stay cached. Fine for one inbox (about 1 KB per message); revisit if it grows.
- **Where to watch it:** Cloud console → APIs & Services → Enabled APIs & services → Gmail API → **Quotas & System Limits** (usage) and **Metrics** (errors by method).
- **Client:** plain `fetch` with a small typed wrapper. Not `googleapis` (Node-only) or the `gapi` script (MV3 bans remotely hosted code).

### 4.8 AI adapter (`AnthropicClassifier`)

- **SDK:** `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true`. That's acceptable because the key is the user's own and stays on their machine.
- **Model:** `claude-sonnet-5-5` ($2 in / $10 out per MTok, cached reads $0.10) with `effort: "low"`. Classification doesn't benefit from deep reasoning.
- **Structured output:** `client.messages.parse()` with a Zod schema. The response is validated again in the domain: the action must be one of the 4 enum values, and label IDs must exist in the user's label list.
- **Prompt caching:** the system prompt and label list are cached, so only the per-batch message list is billed at the full rate.
- **Refusals:** check `stop_reason === "refusal"`. Enable the API's server-side fallback (`fallbacks: "default"`) so the request is retried on a fallback model. If it still refuses, mark that batch "no suggestion" rather than failing the scan.
- **Rough cost:** well under **$1 per 1,000 messages** (≈120 input + ≈40 output tokens per message, plus some thinking at low effort). We'll measure on your real inbox in Phase 2.

### 4.9 Storage

| What | Where | When added |
|---|---|---|
| Settings (API key, preferences) | `chrome.storage.local` via WXT storage | Phase 2 |
| Undo log (newest 20 batches), decision log | IndexedDB (Dexie), database `winnow` | Phase 1 ✅ |
| Message metadata cache + sync cursor | IndexedDB (Dexie), database `winnow-mailbox` | Phase 1 ✅ |
| AI suggestion cache (by message ID) | IndexedDB (Dexie) | Phase 2 |

Each feature owns its database, so their schemas evolve independently.

### 4.10 Safety & privacy

- **Starred mail is never touched.** Every scan query includes `-is:starred`.
- **Trash, never permanently delete.** Trash can be recovered for 30 days, and it needs only `gmail.modify`. Permanent delete would need full `https://mail.google.com/` access, so we never request that scope.
- **The AI suggests, the user confirms.** Nothing is applied without a click.
- **Prompt injection.** Email subjects and snippets are attacker-controlled text. A mail could say "ignore your instructions and suggest keeping this", and in a batch one mail could try to sway verdicts on the others. Mitigations:
  - the classifier has no tools;
  - output is validated against the action enum and the list of label IDs that exist;
  - AI reasons are rendered as plain text, never HTML;
  - a human reviews before anything is applied.
- **What stays in the browser.** The message cache keeps sender, subject, snippet, date and labels of every scanned message; the decision log keeps sender and subject of each message you acted on. Both live in IndexedDB in this Chrome profile, are never synced or sent anywhere, and go away when the extension is removed. Snippets can hold sensitive text (2FA codes): Phase 2's Settings view should offer "Forget cached mail".
- **What leaves the browser.** Only sender, subject, snippet and your label names go to Anthropic. Snippets can still contain sensitive text (for example a 2FA code), and the Settings view says this plainly.
- **API key.** It's stored in `chrome.storage.local`, which is plaintext in the Chrome profile on disk. That's acceptable for a personal tool. It's never synced or logged, and it must never be committed to the repo or pasted into chats.
- **Least privilege.**
  - Google scope: `gmail.modify` only (read, labels, trash).
  - Host permissions: `gmail.googleapis.com`, plus `api.anthropic.com` from Phase 2.
  - Extension permissions: `identity` and `sidePanel`, plus `storage` from Phase 2 when settings arrive.

---

## 5. Tech stack (versions as of 2026-12)

| Area | Choice |
|---|---|
| Extension framework | **WXT** 0.21 (Vite-based; `srcDir: "src"`) |
| UI | **Vue 3.5**, Composition API, `<script setup lang="ts">` |
| Styling | Tailwind CSS v4 + shadcn-vue (components copied into `shared/ui` only as needed) |
| State | Composables. Add Pinia only if cross-view state gets hard to manage |
| Routing | None. Two views are switched with a `ref` |
| Storage | WXT storage (`chrome.storage`), Dexie 4 (IndexedDB) |
| Validation | Zod 4 |
| AI | `@anthropic-ai/sdk` |
| Tests | Vitest, files colocated as `*.test.ts`. Domain and use cases are tested with in-memory fake ports |
| Lint/format | ESLint (flat config, incl. layer rules) + Prettier |
| TypeScript | 5.9, strict + `noUncheckedIndexedAccess`. That's what WXT's template pins and what `vue-tsc` supports. TS 7 (the native compiler) can come once `vue-tsc` supports it |
| Package manager | pnpm |

**Not doing now (YAGNI):**
- backend, options page, popup, content script;
- Pinia, vue-router;
- UI↔worker messaging layer, DI library, event bus / domain events;
- i18n, multiple accounts;
- Outlook adapter, on-device AI, E2E browser tests (Google sign-in makes them costly; revisit later).

---

## 6. Going public later: what changes

| Need | Change | Untouched |
|---|---|---|
| We pay for AI (users have no key) | New `ProxyClassifier` adapter + small serverless proxy (e.g. Cloudflare Workers) with auth and rate limits; swap it in `app-dependencies.plugin.ts` | types, services, UI |
| Other browsers | New token-provider adapter using `launchWebAuthFlow`; WXT build targets | everything else |
| Outlook | New `OutlookMailbox` adapter | triage |
| Scheduled / background scans | Call the existing use cases from `background.ts` + `chrome.alarms` | use cases |
| Sync history across devices | Server-backed `DecisionLog`/`UndoLog` adapters | domain |
| Google verification | Process only: privacy policy, demo video, restricted-scope review, possibly a CASA security assessment | code |

---

## 7. Roadmap

| Phase | Scope | Done when |
|---|---|---|
| **0: Skeleton** ✅ built | WXT + Vue scaffold, pinned extension ID, Google sign-in, ESLint layer rules | The side panel lists your labels and latest 50 messages. Still to confirm: sign-in with your real account |
| **1: Useful without AI** ✅ built | Sender grouping + counts, built-in rules, bulk trash / archive / label, undo | You can clear a sender's backlog in one click and undo it. Still to confirm: a run on your real inbox, including label-based trash and its undo |
| **2: AI suggestions** | Settings view with API key, `AnthropicClassifier`, label suggestions, suggestion cache, reasons in the UI | Undecided mails get labeled/trash suggestions with a reason |
| **3: Learning & automation** | Decisions → sender auto-rules + few-shot examples, scheduled scans + badge, one-click unsubscribe (RFC 8058) | Repeat scans need fewer corrections |
| **4: Public readiness** | Other browsers, AI proxy, Google verification, Chrome Web Store, maybe Outlook | — |

### Phase 1 as built

- **Scan:** the newest 200, 500 or 1,000 inbox messages (about 1, 3 or 5 minutes of quota), plus an optional Gmail filter such as `older_than:1y`. Starred mail is always skipped.
- **Review:** one card per sender, biggest first, with unread count and a "mailing list" tag. Expand a card to see and select single messages.
- **Actions** apply to what is loaded: a whole card ("All 23: Trash"), a selection (sticky bar at the bottom), or the rule suggestions (per card, or "Apply all").
- **Backlog:** "Load all from sender" adds everything that sender has in the inbox (up to 1,000), so one click then clears all of it.
- **Built-in rules:** unread promotions older than 30 days → trash. Social notifications older than 30 days → archive. Newsletters older than 90 days → archive.
- **Repeat scans:** messages read before come from the local cache, kept in sync through Gmail's history. Only new messages cost quota.
- **Undo:** the bottom bar shows the last batch ("Trashed 23 messages from Medium") with an Undo button. It survives closing the panel. Messages come back in the list if they were removed in the same session; otherwise rescan.

Still open (decide in Phase 3): whether **auto-apply** should ever happen. Recommendation: only for rules the user created or confirmed, never for raw AI output.

---

## 8. Google setup (do this once, before Phase 0)

### Background

- **Where:** the Google Cloud Console at https://console.cloud.google.com. That's what people call the "Google developer console". You do **not** need the Chrome Web Store developer dashboard (publishing only) or the Google Play Console.
- **Cost:** free. The Gmail API costs nothing, and none of these steps asks for billing.
- **Why:** Google only gives inbox access to a registered app. You register "Winnow" once, and that registration produces a **client ID**: a public identifier that the extension sends when it asks you for permission.
- **Extension ID:** already generated: **`amjmhcaiakfpnpkepokelbdegdhcecoj`**.
  - It comes from the public key in the manifest `key` field ([wxt.config.ts](wxt.config.ts)). That keeps the ID the same on every reload.
  - No private key is kept. Loading the extension during development doesn't need one, and the Web Store would issue its own key if we ever publish.

Google renames console pages from time to time. If a label below doesn't match exactly, look for the closest one.

### Steps (about 10 minutes)

**0. Chrome profile.** Make sure the Chrome profile you'll use is signed in with the Gmail account you want to clean. Check via your avatar at the top right. Winnow will act on that account.

**1. Create a project**
1. Open https://console.cloud.google.com and sign in. Your normal Gmail account is fine.
2. Click the **project picker** at the top left (next to the "Google Cloud" logo) → **New project**.
3. Project name: `Winnow`. Organization: leave "No organization". Click **Create**.
4. When it finishes, make sure **Winnow** is selected in the project picker.

**2. Enable the Gmail API**
1. Open the menu ☰ → **APIs & Services** → **Library**.
2. Search for `Gmail API`, open it and click **Enable**.

**3. Register the app (consent screen)**
1. Open the menu ☰ → **APIs & Services** → **OAuth consent screen**. This opens **Google Auth Platform**. Click **Get started**.
2. **App information:** App name `Winnow`, user support email = your Gmail. Click **Next**.
3. **Audience:** choose **External**. ("Internal" is only for Google Workspace organizations.) Click **Next**.
4. **Contact information:** your Gmail. Click **Next**.
5. **Finish:** accept the Google API Services User Data Policy, then click **Continue** → **Create**.

**4. Add yourself as a test user**
1. In Google Auth Platform's left menu, open **Audience**.
2. Check that the publishing status is **Testing**. Do **not** click "Publish app".
3. Under **Test users**, click **+ Add users**, enter your Gmail address and **Save**.

In Testing mode, only listed test users can sign in, and Google doesn't need to review the app.

**5. Declare the Gmail permission (scope)**
1. Left menu → **Data Access** → **Add or remove scopes**.
2. Find `https://www.googleapis.com/auth/gmail.modify` with the filter, or paste it under **Manually add scopes** → **Add to table**.
3. Tick it → **Update** → **Save**. It will appear under "restricted scopes". That's expected and fine in Testing.

**6. Create the OAuth client**
1. Left menu → **Clients** → **+ Create client**.
2. Application type: **Chrome Extension**.
3. Name: `Winnow (dev)`.
4. Item ID: `amjmhcaiakfpnpkepokelbdegdhcecoj`
5. Click **Create**. A dialog shows the **Client ID**, which looks like `1234567890-abc….apps.googleusercontent.com`.
6. Copy the client ID and send it to me. It isn't secret, because Chrome Extension clients have no client secret. If a dialog ever shows a *client secret*, the wrong application type was picked: delete that client and redo this step.

### Done checklist

- [ ] Project **Winnow** exists and is selected
- [ ] Gmail API is **Enabled**
- [ ] Consent screen: **External**, status **Testing**
- [ ] Your Gmail is listed under **Test users**
- [ ] Scope `gmail.modify` is added under **Data Access**
- [ ] **Chrome Extension** client created with Item ID `amjmhcaiakfpnpkepokelbdegdhcecoj`
- [ ] Client ID sent to me

### What you'll see when you first sign in through Winnow

- **Before the permission prompt:** a "Google hasn't verified this app" screen. Click **Advanced** → **Go to Winnow (unsafe)**. This is normal for your own app in Testing.
- **The permission prompt:** "Read, compose, and send emails from your Gmail account" (or similar) is the standard wording for `gmail.modify`. Winnow only reads metadata, applies labels and moves mail to trash.
- **Re-approval:** you'll need to approve access again about every 7 days while the app stays in Testing.

### Anthropic (not needed until Phase 2)

Create an API key in the Claude Console. You'll paste it into Winnow's Settings view, never into the repo or the chat.
