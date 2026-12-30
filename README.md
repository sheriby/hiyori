<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">Learn Japanese through stories, from kana to N2 dialogue.</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[简体中文](README_CN.md) · [Android guide](ANDROID.md) · [Changelog](CHANGELOG.md) · [Data credits](data/NOTICE.md)

Hiyori is a local-first Japanese learning app for Chinese speakers. All four stages from **N5 through N2** are live and accessible from the desktop header or Android menu—**63 lessons**, **4,741 course words**, **403 structured grammar entries**, and **137 same-family grammar comparison tables**, built around the 6-character Hoshikawa High School library committee and Café Hoshizora story world with balanced quizzes and full explanations across every stage:

| Stage | Story arc | Lessons & topics | Grammar guide & comparison tables |
| --- | --- | --- | --- |
| **N5** | [Hoshikawa Library & Café v4](docs/n5/v4/README.md) | 24 lessons · 7 pre-unit topics · vocabulary book | 81 grammar entries (7 chapters) |
| **N4** | [Summer Days & School Festival](docs/n4/README.md) | 12 units · 4 unit reviews · vocabulary book | 98 grammar entries · 49 comparison tables |
| **N3** | [Late Autumn Book Week & Winter Café](docs/n3/README.md) | 12 units · 4 unit reviews · vocabulary book | 101 grammar entries · 41 comparison tables |
| **N2** | [Spring Book Fair & Year-End Finale](docs/n2/README.md) | 15 units · 5 unit reviews · vocabulary book | 123 grammar entries · 47 comparison tables |

**Works locally with no account required.** Ships with 3,390 bundled pure Style-Bert-VITS2 audio tracks and a 217,506-entry offline Japanese–Chinese dictionary; stage packs and secondary routes load lazily on demand (cold-start core entry bundle **`0.26 MB`**, 0 Vite warnings, all 52 Vue SFCs `< 900` lines).

## Screenshots

### Desktop

| Study dashboard | Dialogue and vocabulary lookup |
| --- | --- |
| ![Home with lesson progress and daily review](docs/screenshots/desktop-home.png) | ![N5 dialogue with a vocabulary sidebar](docs/screenshots/desktop-lesson.png) |

### Android

| Flashcards | Dialogue | Practice |
| --- | --- | --- |
| ![Word card with an example sentence](docs/screenshots/android-flash.png) | ![Hoshikawa High School library committee dialogue between Kohane and Yuzuha](docs/screenshots/android-lesson.png) | ![Daily quiz and practice drills](docs/screenshots/android-practice.png) |

## Core learning features

- **FSRS-6 spaced repetition & daily goal loop**: 4-grade card ratings (`Again` / `Hard` / `Good` / `Easy`) with live next-interval previews, a clickable daily goal progress ring on the home dashboard, a 7-day due-load forecast chart, targeted leech drills (`#flash/leech`), and one-tap backlog snoozing.
- **Conjugation Dojo & all-level practice**: Interactive conjugation trainer across N5–N2 (`#dojo`) with persisted mastery across **14 verb & adjective forms**, weak-form focus mode, miss-only retry, and keystroke hints alongside N4–N2 recall, ordering, dictation, and weak-target quizzes.
- **Kana & Tokyo Pitch-Accent Mastery Lab**: Confusable shape clinic, minimal-pair listening drills (voicing, long vowels, sokuon, youon), hiragana↔katakana cross-script quizzes, plus a **native-speaker Tokyo pitch-accent clinic** (`#kana-lab/pitch`) covering all 4 pitch patterns, 7 homophone minimal pairs, and odaka + particle が discrimination with persisted mastery across all four clinics.
- **Shadowing 2.0**: Adaptive post-line pause gaps, 5 seamless live playback speeds (`0.75×`–`1.25×`), and single-line loop repeat in reading and blind-listening views with persisted speed and pause-gap preferences.
- **217,506-entry offline dictionary & personal sentence-mining corpus**: Consistent across Desktop Node, Tauri, Android native SQLite, and Mobile Web Worker; includes embedded 10-form verb / 5-form adjective conjugation tables, 13,108 structured kanji reading cards, godan causative-passive and romaji `てわいけない` deinflection, and pitch-accent contour diagrams. Saving a word captures its source sentence and audio clip (`Sentence Mining`); **Saved (`#saved`)** supports instant search, one-tap custom flashcard review, one-click Markdown copy, and formula-safe **Anki TSV** cross-platform export.
- **Site-wide romaji search, HIG polish & WCAG 2.1 AA accessibility**: Instant romaji search across catalog, reference, and saved surfaces (Courses, Words, Grammar, Vocabulary Book, Word Guide, and Saved) with a global `/` shortcut; non-blocking onboarding for first-time learners; Apple HIG light/dark polish with verified contrast ratios, skip-to-content link, modal dialog focus trapping/restoration, WAI-ARIA arrow-key tablists, and polite `aria-live` route announcements.

## Try a lesson

Use Node.js 24 and npm. Run these commands in a terminal.

```sh
git clone https://github.com/sheriby/hiyori.git
cd hiyori
npm ci
npm start
```

Open [Hiyori](http://127.0.0.1:5286/) in your browser. The local Node server handles dictionary queries, audio requests, and optional LAN sync.

1. Start with [kana](http://127.0.0.1:5286/#kana), the [Kana & Pitch Mastery Lab](http://127.0.0.1:5286/#kana-lab), [pre-unit topic guides](http://127.0.0.1:5286/#topics), or [the first N5 dialogue](http://127.0.0.1:5286/#lesson/0). Switch between N5, N4, N3, and N2 anytime from the header stage switcher.
2. Each N5 lesson has six [sections](http://127.0.0.1:5286/#flash/lesson/0): sections 1–4 cover vocabulary, dialogue, grammar, blind listening, and 8-question checks; section 5 unlocks full translation and distractor breakdowns after 3 reading questions; section 6 runs a three-step speaking loop with substitution drills. N4–N2 units pair scene dialogues, structured grammar guides, and same-family comparison tables with cloze reading, multi-passage comprehension, speaking responses, and unit reviews. Open [Courses](http://127.0.0.1:5286/#lessons) and press `/` to search units, words, or grammar with romaji or Japanese input.
3. Open [blind listening](http://127.0.0.1:5286/#listen/0) to practice with Shadowing 2.0 pause gaps, single-line repeat, and live speed controls, revealing the current line or translation only when needed.
4. Open [Practice](http://127.0.0.1:5286/#practice) or the [Conjugation Dojo](http://127.0.0.1:5286/#dojo) for 14-form conjugation mastery, miss-only retry, recall, dictation, and weak-point reviews. Word inputs convert romaji to kana automatically; Android provides a built-in romaji keyboard by default with a bottom-left toggle for the system keyboard.

Progress, favorites, mined sentence contexts, clinic mastery stats, and voice settings live in local storage. Use the same browser profile, hostname, and port to resume. Clearing site or app data removes local records.

Open **Progress Backup** from the desktop footer or Android menu to run **bidirectional LAN sync**, **export/import merged JSON backups**, or roll back to automatic local snapshots. On a trusted Wi-Fi network, enable LAN sync on desktop to generate a one-time 8-digit pairing code, then enter the desktop's private LAN IP and code on Android to merge lessons, FSRS cards, favorites, mined contexts, and daily study time in both directions. Both desktop and Android enforce strict RFC1918 private-LAN and loopback IP allowlists; keep port 5287 off the public internet.

Appearance follows the system by default. Use the appearance icon in the desktop toolbar or **… → Appearance** on Android to select light, dark, or system mode.

## Dictionary and audio

The offline Japanese–Chinese dictionary ships in `lexicon/ja-zh.sqlite.gz` (**217,506 entries** and **13,108 structured kanji records**), supporting compound deinflection across N5–N2 (including godan causative-passive, obligation/prohibition, romaji `てわいけない`, and literary negative forms), embedded 10/5-form verb & adjective conjugation tables, and pitch-accent contour diagrams. The first desktop lookup creates a local SQLite cache in `lexicon/`; Android bundles a trimmed core library and queries it read-only via system SQLite.

The bundle includes **3,390 pure Style-Bert-VITS2 audio tracks** (zero legacy TTS residue, 100% lossless loudness-aligned master, 0 clipping) covering kana, daily sentences, voice previews, all 7 pre-unit topics, and all 24 N5 lessons. Kana use [WEB JAPANESE BOOKS’ Minimum Japanese recordings](https://webjapanese.com/archives/6539) (CC BY-SA) regardless of the selected voice. Course speech is synthesized purely with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) models), with **Kohane** narrating vocabulary cards alongside dedicated character voices for all [six main cast members](docs/characters.md) (**Kohane**, **Yuzuha**, **Miori**, **Nanase**, **Teacher Hoshino**, and **Kinoshita**).

## Desktop and Android apps

### Desktop app (Tauri v2)

The repository includes a Tauri v2 desktop shell (`src-tauri/`) that runs Hiyori as a standalone app on macOS (Apple Silicon / Intel), Windows, and Linux—no separate `server.cjs` required. It provides debounced window-state persistence (clamped safely to connected displays), native Study and View menus, atomic safe export for `.json`, `.tsv`, and `.md` files, bundled N5–N2 courses, 32 kbps N5 audio, the offline SQLite dictionary, and RFC1918-restricted port-5287 LAN sync. With Rust (`rustc` / `cargo`) and platform build tools installed (Xcode Command Line Tools on macOS; optional `ffmpeg` for voice compression):

```sh
npm run desktop:dev    # Launch desktop dev window with hot reload
npm run desktop:build  # Build installer for the current platform (.app/.dmg on macOS)
```

Tagged releases build the Android APK and all four desktop targets in parallel via GitHub Actions and publish them with unified checksums. You can also run the `Desktop App` workflow manually from Actions for preview builds on `main`.

### Android

The Capacitor app bundles the trimmed offline SQLite dictionary (39,348 entries / 4,305 kanji), default N5 audio, 27 cold-start persistent storage keys, layered haptic feedback, and native `FileProvider` sharing/export for `.json`, `.tsv`, and `.md` files. With JDK 21 and Android SDK 36 installed, run `npm run android:apk` to build a debug APK and study offline; without a JDK, `node scripts/mobile-build.cjs --android` falls back automatically to `ffmpeg` for cover art cropping.

To transfer additional course audio over a trusted Wi-Fi network, run `npm run android:share` on desktop and enter the displayed private LAN IP and pairing code on Android. Stop sharing with `Ctrl+C` and keep port 5287 off the public internet. See [ANDROID.md](ANDROID.md) for installation and offline usage details.

## Development and verification

Run the full unit, curriculum, dictionary, architecture, and accessibility verification suites with Node.js 24 (see [docs/architecture.md](docs/architecture.md) and [AGENTS.md](AGENTS.md) for project layout and testing conventions):

| Command | Scope |
| --- | --- |
| `npm test` | Typecheck, core build & 36 unit suites (curriculum, FSRS, Dojo, Kana & Pitch Lab, sentence mining, sync, dictionary, pitch, architecture & Tauri checks) |
| `npm run build:web` | Production desktop web bundle (`dist-web/`) |
| `npm run test:bundle` | Cold-start chunk budget (`< 1.8 MB`, current core entry `0.26 MB`), async chunks & zero Vite warnings gate |
| `npm run test:desktop` | Playwright desktop E2E UI & accessibility suite (requires local server on `127.0.0.1:5286`) |
| `npm run test:mobile` | Playwright mobile E2E suite (requires built `dist/` preview server) |
| `npm run test:a11y` | Dedicated WCAG 2.1 AA skip-link, dialog focus trap/restore, tablist & live-announcer E2E gate |
| `npm run test:soak` | Long-session memory, DOM node & event-listener leak soak test |

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Releases](docs/releases/README.md)

## Credits

Original source code is licensed under [Apache-2.0](LICENSE). Course data, dictionary content, synthesized audio, and artwork have [separate terms](NOTICE).

- Course and dictionary data include material from OpenJLPT, Tomoshi, and JMdict. See [data notices](data/NOTICE.md) for attribution and licenses.
- Course speech is synthesized purely with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 JVNV models).
- [Illustrations](assets/illustrations.md) · [N5 v3 art notes](assets/n5-v3-art.md) · [Characters](docs/characters.md)
