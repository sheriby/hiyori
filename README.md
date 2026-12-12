# hiyori

[简体中文](README_CN.md) · [Android guide](ANDROID.md) · [Data credits](data/NOTICE.md)

Hiyori is a local-first Japanese learning app for Chinese speakers. Start with kana, then follow a course from N5 through N2. Each level has 18 lessons. N5 has the most detailed material, with 108 scenes and 840 lines of Japanese.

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

Use Node.js 24 and npm. From the repository root, run the following commands.

```sh
npm ci
npm start
```

Open [Hiyori](http://127.0.0.1:5286/) in your browser. The desktop app needs no build step. Use the Node server for dictionary queries and audio requests.

1. Start with [kana](http://127.0.0.1:5286/#kana) or [the first N5 dialogue](http://127.0.0.1:5286/#lesson/0).
2. Study the vocabulary and grammar in context. Hover over a Japanese word to highlight it and double-click to look it up.
3. Try [listening without the transcript](http://127.0.0.1:5286/#listen/0). Reveal the current line or its translation when needed.
4. Open [practice](http://127.0.0.1:5286/#practice) for dictation, recall and quizzes. The word input converts romaji to kana. Review mistakes after each session.

Progress, favorites and voice settings live in browser storage. Use the same browser profile, hostname and port to resume. Clearing site data removes local records. Android keeps a separate history.

## Dictionary and audio

The Japanese–Chinese dictionary ships in `lexicon/ja-zh.sqlite.gz`. The first desktop lookup creates a local SQLite cache in that directory.

Existing MP3s in `assets/voices/` play without a synthesis engine. Audio coverage varies by voice. Missing clips require a separate local VOICEVOX setup. A fresh checkout does not include the engine, voice models or generated cache.

The current macOS worker uses CPU synthesis. It expects `.voicevox/bin/python` with NumPy and `voicevox_core`, a VOICEVOX ONNX Runtime dylib, Open JTalk dictionary 1.11, models `0.vvm` and `5.vvm` under `.voicevox/`, and the `lame` executable. See [the worker](scripts/word-voice.py) for exact paths. Generated clips are cached in `.voicevox/cache/`.

## Android

The Capacitor app shares the web course and includes the offline dictionary. With JDK 21 and Android SDK 36 installed, run `npm run android:apk` to build a debug APK. The build includes eligible course clips from the local synthesis cache. Available audio depends on the build machine.

To download course audio, connect both devices to a trusted Wi-Fi network, run `npm run android:share` and enter the displayed IP address and pairing code on the phone. Stop sharing with Ctrl+C. Keep port 5287 off the public internet. See [ANDROID.md](ANDROID.md) for installation and offline use.

## Development

Run `npm test` for course integrity, review logic, romaji, dictionary and learning statistics. [AGENTS.md](AGENTS.md) covers the project structure and separate browser tests.

## Credits

- Course and dictionary data include material from OpenJLPT, Tomoshi and JMdict. See [data notices](data/NOTICE.md) for attribution and licenses.
- VOICEVOX:四国めたん · VOICEVOX:雨晴はう · VOICEVOX:春日部つむぎ
- [Illustrations](assets/illustrations.md) · [N5 cover art](assets/n5-covers.md)
