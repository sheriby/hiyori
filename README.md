<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">Learn Japanese through stories, from kana to N2 dialogue.</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[简体中文](README_CN.md) · [Android guide](ANDROID.md) · [Data credits](data/NOTICE.md)

Hiyori is a local-first Japanese learning app for Chinese speakers. All four stages from **N5 through N2** are live and accessible from the desktop header or Android menu—**63 lessons**, **403 structured grammar entries**, **137 same-family grammar comparison tables**, and **5,000+ vocabulary entries**, organized around the Hoshikawa High School library committee and Café Hoshizora story world:

- **[N5 "Hoshikawa Library & Café" v4](docs/n5/v4/README.md)**: 24 six-section lessons, 7 pre-unit topic guides, standalone vocabulary book, and an 81-point structured grammar guide with full offline audio.
- **[N4](docs/n4/README.md) · [N3](docs/n3/README.md) · [N2](docs/n2/README.md) (TRY! Theme Units)**: 12 N4 units, 12 N3 units, and 15 N2 units featuring scene dialogues with chunk breakdowns, 322 structured grammar guides, 137 same-family comparison tables, cloze and multi-passage reading, three-step speaking drills, and unit reviews.

**Works locally with no account required.** Bundled N5 audio and the offline Japanese–Chinese dictionary work out of the box, while N4–N2 stage packs load lazily on demand (cold-start entry bundle `~0.51 MB`, zero Vite dynamic-import warnings).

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

- **FSRS-6 spaced repetition**: 4-grade card ratings (`Again` / `Hard` / `Good` / `Easy`) with live next-interval previews, a 7-day due-load forecast on the home dashboard, targeted leech drills for high-lapse words, and adjustable daily review goals (`15` / `20` / `30` / `50`).
- **Conjugation Dojo & all-level practice**: Interactive conjugation trainer across N5–N2 covering **10 verb forms** (`ます`, `て`, `ない`, `た`, potential, volitional, passive, causative, conditional `ば`, imperative) and **5 adjective forms** (negative, past, past-negative, `て`, adverbial) with real-time romaji-to-kana input and rule explanations, alongside N4–N2 recall, ordering, dictation, and cross-lesson weak-target quizzes.
- **Kana Mastery Lab**: Confusable shape clinic (`シ/ツ`, `ソ/ン`, `ぬ/め`, `わ/れ/ね`, etc.), minimal-pair listening drills across voicing, long vowels, sokuon, and youon, plus hiragana↔katakana cross-script quizzes.
- **Shadowing 2.0**: Adaptive post-line pause gaps for speaking aloud, 5 seamless live playback speeds (`0.75×`–`1.25×`), and single-line loop repeat in both reading and blind-listening views.
- **Sentence Mining & Personal Corpus**: Hover and double-click (desktop) or tap (touch) any Japanese word in dialogues, grammar examples, comparison tables, or reading passages to look it up with automatic source-sentence capture. Saving or adding a word to review stores its original sentence and audio clip so flashcards display real context; **Saved (`#saved`)** provides instant search across forms, readings, meanings, and mined quotes, level filters (`N5`–`N2` and dictionary-mined words), and one-tap custom flashcard sessions.
- **Catalog search, onboarding & WCAG 2.1 AA accessibility**: Native search bar across Courses, Vocabulary, and Grammar catalogs; a non-blocking inline onboarding card for first-time learners; system-following light and dark themes; full keyboard navigation including a skip-to-content link, polite `aria-live` route announcements, modal dialog focus trapping and focus restoration, and WAI-ARIA arrow-key tablists.

## Try a lesson

Use Node.js 24 and npm. Run these commands in a terminal.

```sh
git clone https://github.com/sheriby/hiyori.git
cd hiyori
npm ci
npm start
```

Open [Hiyori](http://127.0.0.1:5286/) in your browser. The local Node server handles dictionary queries, audio requests, and optional LAN sync.

1. Start with [kana](http://127.0.0.1:5286/#kana) and the [Kana Mastery Lab](http://127.0.0.1:5286/#kana-lab), [pre-unit topic guides](http://127.0.0.1:5286/#topics), or [the first N5 dialogue](http://127.0.0.1:5286/#lesson/0). Switch between N5, N4, N3, and N2 anytime from the header stage switcher.
2. Each N5 lesson has six [sections](http://127.0.0.1:5286/#flash/lesson/0): sections 1–4 cover vocabulary, dialogue, grammar, blind listening, and 8-question checks; section 5 unlocks full translation and distractor breakdowns after 3 reading questions; section 6 runs a three-step speaking loop with substitution drills. N4–N2 units pair scene dialogues, structured grammar guides, and same-family comparison tables with cloze reading, multi-passage comprehension, speaking responses, and unit reviews. Open [Courses](http://127.0.0.1:5286/#lessons) to browse or search units, topics, and reviews.
3. Open [blind listening](http://127.0.0.1:5286/#listen/0) to practice with Shadowing 2.0 pause gaps, single-line repeat, and live speed controls, revealing the current line or translation only when needed.
4. Open [Practice](http://127.0.0.1:5286/#practice) or the [Conjugation Dojo](http://127.0.0.1:5286/#dojo) for targeted drills, recall, dictation, and weak-point reviews. Word inputs convert romaji to kana automatically; Android provides a built-in romaji keyboard by default with a bottom-left toggle for the system keyboard.

Progress, favorites, mined sentence contexts, and voice settings live in local storage. Use the same browser profile, hostname, and port to resume. Clearing site or app data removes local records.

Open **Progress Backup** from the desktop footer or Android menu to run **bidirectional LAN sync**, **export/import merged JSON backups**, or roll back to automatic local snapshots. On a trusted Wi-Fi network, enable LAN sync on desktop to generate a one-time 8-digit pairing code, then enter the desktop's private LAN IP and code on Android to merge lessons, FSRS cards, favorites, mined contexts, and daily study time in both directions. Both desktop and Android enforce strict RFC1918 private-LAN and loopback IP allowlists; keep port 5287 off the public internet.

Appearance follows the system by default. Use the half-shaded circle in the desktop toolbar or **… → Appearance** on Android to select light, dark, or system mode.

## Dictionary and audio

The offline Japanese–Chinese dictionary ships in `lexicon/ja-zh.sqlite.gz`, supporting compound deinflection across N5–N2 (including causative-passive, obligation/prohibition, and literary negative forms) alongside pitch-accent contour diagrams. The first desktop lookup creates a local SQLite cache in `lexicon/`; Android extracts ~80 MiB into private app storage on first lookup and queries it read-only via system SQLite.

The bundle includes **3,390 bundled Style-Bert-VITS2 audio clips** covering kana, daily sentences, voice previews, all 7 pre-unit topics, and all 24 N5 lessons. Kana use [WEB JAPANESE BOOKS’ Minimum Japanese recordings](https://webjapanese.com/archives/6539) (CC BY-SA) regardless of the selected voice. Course speech is synthesized purely with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) models), with **Kohane** narrating vocabulary, examples, and reading passages alongside dedicated character voices for **Yuzuha**, **Nanase**, **Miori**, **Teacher Hoshino**, and **Kinoshita**.

## Desktop and Android apps

### Desktop app (Tauri v2)

The repository includes a Tauri v2 desktop shell (`src-tauri/`) that runs Hiyori as a standalone app on macOS (Apple Silicon / Intel), Windows, and Linux—no separate `server.cjs` required. It adds window-state persistence (size and position clamped safely to connected displays), native Study and View menus, full keyboard shortcuts, bundled courses, 32 kbps N5 audio, the core offline SQLite dictionary, and RFC1918-restricted port-5287 LAN sync. With Rust (`rustc` / `cargo`) and platform build tools installed (Xcode Command Line Tools on macOS; optional `ffmpeg` for voice compression):

```sh
npm run desktop:dev    # Launch desktop dev window with hot reload
npm run desktop:build  # Build installer for the current platform (.app/.dmg on macOS)
```

Tagged releases build the Android APK and all four desktop targets in parallel via GitHub Actions and publish them with unified checksums. You can also run the `Desktop App` workflow manually from Actions for preview builds on `main`.

### Android

The Capacitor app bundles the offline dictionary and default N5 audio with layered haptic feedback and native progress export/sync. With JDK 21 and Android SDK 36 installed, run `npm run android:apk` to build a debug APK and study N5 offline without a desktop connection.

To transfer additional course audio over a trusted Wi-Fi network, run `npm run android:share` on desktop and enter the displayed private LAN IP and pairing code on Android. Stop sharing with `Ctrl+C` and keep port 5287 off the public internet. See [ANDROID.md](ANDROID.md) for installation and offline usage details.

## Development and verification

Run the full unit, curriculum, dictionary, architecture, and accessibility verification suites with Node.js 24:

```sh
npm test            # Typecheck, core build, curriculum, FSRS, Dojo, Kana Lab, dictionary & architecture tests
npm run test:bundle # Cold-start chunk budget & zero Vite dynamic-import warning gate
npm run test:desktop # Playwright desktop E2E suite (requires local server on 127.0.0.1:5286)
npm run test:mobile  # Playwright mobile E2E suite (requires built dist/ preview server)
npm run test:a11y    # WCAG / WAI-ARIA skip-link, dialog focus trap/restore & tablist E2E gate
npm run test:soak    # Long-session memory, DOM node & event-listener leak soak test
```

See [AGENTS.md](AGENTS.md) for project layout, local preview servers, and testing conventions.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Releases](docs/releases/README.md)

## Credits

Original source code is licensed under [Apache-2.0](LICENSE). Course data, dictionary content, synthesized audio, and artwork have [separate terms](NOTICE).

- Course and dictionary data include material from OpenJLPT, Tomoshi, and JMdict. See [data notices](data/NOTICE.md) for attribution and licenses.
- Course speech is synthesized with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 JVNV models).
- [Illustrations](assets/illustrations.md) · [N5 v3 art notes](assets/n5-v3-art.md) · [Characters](docs/characters.md)
