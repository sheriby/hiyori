<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">Learn Japanese through stories, from kana to anime dialogue.</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[简体中文](README_CN.md) · [Android guide](ANDROID.md) · [Data credits](data/NOTICE.md)

Hiyori is a local-first Japanese learning app for Chinese speakers. This release ships **[N5 "Hoshikawa Library & Café" v4](docs/n5/v4/README.md)** — a light 24-lesson story track with 7 pre-unit topic guides, a standalone vocabulary book, and a 7-chapter / 81-point structured grammar guide, with a stage switcher in the desktop header and Android menu (N4, N3, and N2 are being re-authored on the TRY! theme-unit curriculum and stay hidden until ready).

**N5 works out of the box.** The default voices and offline dictionary are included. No account is required.

## Screenshots

### Desktop

| Study dashboard | Dialogue and vocabulary lookup |
| --- | --- |
| ![Home with lesson progress and daily review](docs/screenshots/desktop-home.png) | ![N5 dialogue with a vocabulary sidebar](docs/screenshots/desktop-lesson.png) |

### Android

| Flashcards | Dialogue | Practice |
| --- | --- | --- |
| ![Word card with an example sentence](docs/screenshots/android-flash.png) | ![Conversation between Rin and Mio](docs/screenshots/android-lesson.png) | ![Daily quiz and N5 exercises](docs/screenshots/android-practice.png) |

## Try a lesson

Use Node.js 24 and npm. Run these commands in a terminal.

```sh
git clone https://github.com/sheriby/hiyori.git
cd hiyori
npm ci
npm start
```

Open [Hiyori](http://127.0.0.1:5286/) in your browser. The desktop app needs no build step. Use the Node server for dictionary queries and audio requests.

1. Start with [kana](http://127.0.0.1:5286/#kana), [pre-unit topic guides](http://127.0.0.1:5286/#topics), or [the first N5 dialogue](http://127.0.0.1:5286/#lesson/0).
2. Each N5 lesson has six [sections](http://127.0.0.1:5286/#flash/lesson/0). The first four cover vocabulary, dialogue, grammar, listening and eight-question quizzes. In section five, read the text, answer three comprehension questions, and unlock the full Chinese translation with sentence breakdowns and distractor notes. Section six follows a three-step speaking loop: try speaking first, discriminate among three replies, then study the explanation and substitution drill. Each lesson ends with a 20-question quiz, and each three-lesson unit has a 12-question review. Open [Courses](http://127.0.0.1:5286/#lessons) to view unit topics, progress, and reviews. Hover over a Japanese word to highlight it and double-click to look it up.
3. Try [listening without the transcript](http://127.0.0.1:5286/#listen/0). Reveal the current line or its translation when needed.
4. Open [practice](http://127.0.0.1:5286/#practice) for dictation, recall and quizzes. The word input converts romaji to kana. Android opens a built-in romaji keyboard by default. Tap the keyboard icon at the bottom left to use your own keyboard instead. Review mistakes after each session.

Progress, favorites and voice settings live in local storage. Use the same browser profile, hostname and port to resume. Clearing site or app data removes local records.

Open **Progress Backup** from the desktop footer or the Android menu to run **bidirectional LAN sync**, **export/import merged JSON backups**, or manage local snapshots. On a trusted Wi-Fi network, click **开启局域网同步** on desktop to get a one-time 8-digit pairing code, then enter the desktop IP and code on Android to merge completed lessons, FSRS review cards, favorites, and daily study time in both directions (a local previous snapshot is saved automatically before merging). Keep port 5287 off the public internet.

Appearance follows the system by default. Use the half-shaded circle in the desktop toolbar or **… → Appearance** on Android to select light, dark, or system mode.

## Dictionary and audio

The Japanese–Chinese dictionary ships in `lexicon/ja-zh.sqlite.gz`. The first desktop lookup creates a local SQLite cache in that directory. Android extracts about 80 MiB to private app storage on the first lookup, then queries the file read-only with system SQLite.

The bundle ships with default-cast audio for kana, daily sentences, voice previews, all 7 pre-unit topics, and all 24 N5 lessons. Kana use [WEB JAPANESE BOOKS’ Minimum Japanese recordings](https://webjapanese.com/archives/6539) (CC BY-SA) regardless of the selected voice. Course speech is synthesized with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) models), with Yuzuha narrating vocabulary, examples, and reading passages alongside dedicated voices for Kohane, Nanase, Miori, Teacher Hoshino, and Kinoshita.

## Desktop and Android apps

### Desktop app (Tauri v2)

The repository includes a Tauri v2 desktop shell (`src-tauri/`) that runs Hiyori as a standalone app across macOS (Apple Silicon / Intel), Windows, and Linux—no separate `server.cjs` required. Packages bundle all courses, 32 kbps N5 audio, the core offline SQLite dictionary (full JLPT N5–N1, frequent words, course vocab, usage contrasts, and kanji), and port-5287 LAN sync. With Rust (`rustc` / `cargo`) and platform build tools installed (Xcode Command Line Tools on macOS; optional `ffmpeg` for voice compression):

```sh
npm run desktop:dev    # Launch desktop dev window with hot reload
npm run desktop:build  # Build installer for the current platform (.app/.dmg on macOS)
```

Tagged releases build Android APK and all four desktop targets in parallel via GitHub Actions and publish them together with unified checksums. You can also trigger the `Desktop App` workflow manually from Actions to produce preview builds on `main`.

### Android

The Capacitor app includes the offline dictionary and default N5 audio. With JDK 21 and Android SDK 36 installed, run `npm run android:apk` to build a debug APK. You can study N5 offline without a desktop connection.

To download course audio, connect both devices to a trusted Wi-Fi network, run `npm run android:share` and enter the displayed IP address and pairing code on the phone. Stop sharing with Ctrl+C. Keep port 5287 off the public internet. See [ANDROID.md](ANDROID.md) for installation and offline use.

## Development

Run `npm test` for course integrity, review logic, romaji, dictionary and learning statistics. [AGENTS.md](AGENTS.md) covers the project structure and separate browser tests.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Releases](docs/releases/README.md)

## Credits

Original source code is licensed under [Apache-2.0](LICENSE). Course data, dictionary content, synthesized audio and artwork have [separate terms](NOTICE).

- Course and dictionary data include material from OpenJLPT, Tomoshi and JMdict. See [data notices](data/NOTICE.md) for attribution and licenses.
- Course speech is synthesized with [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) (including CC BY-SA 4.0 JVNV models).
- [Illustrations](assets/illustrations.md) · [N5 v3 art notes](assets/n5-v3-art.md) · [N4 v2 art notes](assets/n4-v2-art.md) · [Characters](docs/characters.md)
