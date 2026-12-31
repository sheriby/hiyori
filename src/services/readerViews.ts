// Reader Study Helpers: listening cue, reply practice, study tool dialog trigger, pattern selection, and sources view.
import {
  aud,
  back,
  esc,
  ext,
  head,
  mixedText,
  passageText,
  sourceUrl,
  wordLabel,
} from "../utils/text.ts";
import {
  CUES,
  GRAMMAR,
  LESSONS,
  owners,
  storyClipId,
  storyRef,
  WORDS,
} from "../stores/courseStore.ts";
import {
  selectListeningSentence,
  uiState,
} from "../stores/useAppStore.ts";
import { syncViewEffects } from "../router/routeCoordinator.ts";
import {
  audioState,
  prepareChapter,
  stopSound,
} from "../stores/useAudioStore.ts";
export {
  storyExample,
  storyFeedback,
  storyNames,
  storyWords,
  wordScene,
} from "./storyExamples.ts";
import { storyNames } from "./storyExamples.ts";

export function listeningCue(i: number): string {
  const [line, expression, hint] = CUES[i];
  return (
    '<details class="phonetics"><summary>口语拆解</summary><p><strong lang="ja">' +
    passageText(expression) +
    "</strong>" +
    aud("l" + i + "-" + line, "重听原句") +
    "</p><p>" +
    mixedText(hint) +
    "</p></details>"
  );
}

export function replyPractice(n: number): string {
  const scene = storyRef(n)?.story;
  const prompt = scene?.reply;
  if (!prompt) return "";
  const display = (jp: string) =>
    "<span>" + passageText(jp, [], uiState.showRuby) + "</span>";
  const [j, task] = prompt,
    lines = scene.lines;
  const role = scene.roles?.[j + 1] || storyNames[(j + 1) % 2];
  return `<div class="scene-reply">
    <p>${esc(scene.cue ? "你是" + role + "，" + scene.cue : task)}</p><p lang="ja">${display(lines[j][0])}${aud(storyClipId(n, j), "听对方说")}</p>
    <details><summary>参考回答</summary><p lang="ja">${display(lines[j + 1][0])}${aud(storyClipId(n, j + 1), "听参考回答")}</p><small>${esc(lines[j + 1][1])}</small></details></div>`;
}

export function openStudyTool(tool: string, n: number): void {
  stopSound();
  uiState.studyDialog = { tool, n };
}

export function selectPattern(index: number): void {
  uiState.patternIndex = index;
  stopSound();
  syncViewEffects();
}

export function selectSentence(index: number): void {
  selectListeningSentence(index, () => {
    if (!audioState.activeClip) prepareChapter();
  });
}

export function syncListening(): void {
  if (!uiState.listening) return;
  const { ids } = uiState.listening;
  const playing = audioState.activePreview ? -1 : ids.indexOf(audioState.activeClip);
  if (playing >= 0) selectSentence(playing);
}

export function sources(): string {
  const wordCount = owners.w.reduce((n, s) => n + (s != null ? 1 : 0), 0);
  const ver = typeof __HIYORI_VERSION__ === "string" && __HIYORI_VERSION__ ? "v" + __HIYORI_VERSION__ : "";
  return (
    '<div class="narrow resources">' +
    back("首页", "home") +
    head("学习资料来源", ver ? "HIYORI " + ver : "SOURCES") +
    '<div class="panel"><h2>词汇与语法</h2><p>' +
    "N5 至 N2 的 " +
    wordCount +
    " 个词条（含随课补充词）和 " +
    GRAMMAR.length +
    " 个语法点以 " +
    ext("OpenJLPT", "https://github.com/evanclan/OpenJLPT") +
    " 为基础。N3、N2 的中文释义参考 " +
    ext("Tomoshi", "https://github.com/tomoshi-app/tomoshi-dict-data") +
    "，本站补充讲解及译文。改编数据依 " +
    ext("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/") +
    ' 共享。分级采用社区整理的参考范围。</p><p>词表参考 Jonathan Waller 的 JLPT Resources 与 EDRDG 的 JMdict。日中词典的中文释义、用词辨析来自 Tomoshi © Y1Z，含模型辅助翻译，汉字资料来自 EDRDG 的 KANJIDIC2。完整上游署名见 <a href="data/NOTICE.md">数据来源说明</a>。</p><hr class="divider"><h2>课文与听力</h2><p>' +
    LESSONS.length +
    " 课涵盖以星川高校图书室委员会与喫茶店「ほしぞら」为舞台的 N5 至 N2 原创连贯校园故事，并参考日本国际交流基金《彩》初级主题" +
    '。五十音采用 <a href="https://webjapanese.com/archives/6539" target="_blank" rel="noopener noreferrer">WEB JAPANESE BOOKS《Minimum Japanese》↗</a> 教材录音（CC BY-SA，已裁剪、调平并转码）。其他站内配音由开源引擎 <a href="https://github.com/litagin02/Style-Bert-VITS2" target="_blank" rel="noopener noreferrer">Style-Bert-VITS2 ↗</a> 合成（含按 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> 共享的 <a href="https://huggingface.co/litagin/style_bert_vits2_jvnv" target="_blank" rel="noopener noreferrer">JVNV ↗</a> 语音模型）。</p><div class="source-links">' +
    ext("《彩》入门篇", sourceUrl + "/starter/pdf.html") +
    ext("《彩》初级 1", sourceUrl + "/elementary01/pdf.html") +
    ext("《彩》初级 2", sourceUrl + "/elementary02/pdf.html") +
    ext("艾琳学日语", "https://www.erin.jpf.go.jp/en/") +
    '</div><hr class="divider"><h2>假名与学习目标</h2><div class="source-links">' +
    ext("MARUGOTO+ 假名", "https://a1.marugotoweb.jp/en/hiragana.php") +
    ext("JLPT 等级说明", "https://www.jlpt.jp/about/levelsummary.html") +
    "</div></div></div>"
  );
}
