<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">Learn Japanese through stories, from kana to anime dialogue.</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[简体中文](README_CN.md) · [Android guide](ANDROID.md) · [Data credits](data/NOTICE.md)

Hiyori is a local-first Japanese learning app for Chinese speakers. Start with kana, then follow a course from N5 through N2. There are 78 lessons. [N5](docs/n5/v2/README.md) has 24 lessons in eight units, with 144 sections. N4, N3 and N2 have 18 lessons each.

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

1. Start with [kana](http://127.0.0.1:5286/#kana) or [the first N5 dialogue](http://127.0.0.1:5286/#lesson/0).
2. Each N5 lesson has six [sections](http://127.0.0.1:5286/#flash/lesson/0). The first four cover vocabulary, dialogue, grammar, listening and eight-question quizzes. In section five, read the text, answer questions and study the explanations. Practise three spoken replies in section six. Each lesson ends with a 20-question quiz. Each three-lesson unit has a 12-question review. Open [Courses](http://127.0.0.1:5286/#lessons) to see progress and reviews by unit. Choose a lesson to open its sections, vocabulary (整课单词), text (课文) or quiz (整课测验). Practising the full vocabulary list preserves your section bookmark. Hover over a Japanese word to highlight it and double-click to look it up.
3. Try [listening without the transcript](http://127.0.0.1:5286/#listen/0). Reveal the current line or its translation when needed.
4. Open [practice](http://127.0.0.1:5286/#practice) for dictation, recall and quizzes. The word input converts romaji to kana. Android opens a built-in romaji keyboard by default. Tap the keyboard icon at the bottom left to use your own keyboard instead. Review mistakes after each session.

Progress, favorites and voice settings live in browser storage. Use the same browser profile, hostname and port to resume. Clearing site data removes local records. Android keeps a separate history.

To back up your progress or restore a previous save, open **Progress Backup** from the desktop footer or the Android menu. Clearing app data removes both the original and the backups. Study time and preferences are stored separately.

Appearance follows the system by default. Use the half-shaded circle in the desktop toolbar or **… → Appearance** on Android to select light, dark, or system mode.

## Dictionary and audio

The Japanese–Chinese dictionary ships in `lexicon/ja-zh.sqlite.gz`. The first desktop lookup creates a local SQLite cache in that directory. Android extracts about 80 MiB to private app storage on the first lookup, then queries the file read-only with system SQLite.

The bundle includes 2,769 clips covering kana, daily sentences, voice previews and all 24 N5 lessons with the default cast. Kana use [WEB JAPANESE BOOKS’ Minimum Japanese recordings](https://webjapanese.com/archives/6539) (CC BY-SA) regardless of the selected voice. Shikoku Metan (standard) reads and plays dialogue A. Amehare Hau (standard) plays B. Saved voices are preserved. Choose 恢复默认声线 and save to switch to the bundled cast. Other voices, higher levels and extended dictionary entries may need [local synthesis](docs/voicevox.md). On an Apple Silicon Mac with uv and lame installed, run `npm run voicevox:setup` to install the optional engine.

## Android

The Capacitor app includes the offline dictionary and default N5 audio. With JDK 21 and Android SDK 36 installed, run `npm run android:apk` to build a debug APK. You can study N5 offline without a desktop connection.

To download course audio, connect both devices to a trusted Wi-Fi network, run `npm run android:share` and enter the displayed IP address and pairing code on the phone. Stop sharing with Ctrl+C. Keep port 5287 off the public internet. See [ANDROID.md](ANDROID.md) for installation and offline use.

## Development

Run `npm test` for course integrity, review logic, romaji, dictionary and learning statistics. [AGENTS.md](AGENTS.md) covers the project structure and separate browser tests.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Releases](docs/releases/README.md)

## Credits

Original source code is licensed under [Apache-2.0](LICENSE). Course data, dictionary content, synthesized audio and artwork have [separate terms](NOTICE).

- Course and dictionary data include material from OpenJLPT, Tomoshi and JMdict. See [data notices](data/NOTICE.md) for attribution and licenses.
- VOICEVOX:四国めたん · VOICEVOX:雨晴はう · VOICEVOX:春日部つむぎ
- [Illustrations](assets/illustrations.md) · [N5 cover art](assets/n5-covers.md)
