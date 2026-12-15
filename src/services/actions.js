// Global Event Dispatcher, Keyboard Shortcuts, Lifecycle Handlers, and Japanese Auto-Annotator.
import { icon } from "../utils/icons.js";
import { $, annotateJapanese, plain } from "../utils/text.js";
import {
  episodes,
  LESSONS,
  owners,
  passageClips,
  releaseLevels,
  resetCourseCaches,
  sections,
  storyClips,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  filterRef,
  finished,
  groupSession,
  nextGroup,
  nextUnit,
  platform,
  progress,
  readerSettings,
  rememberLevel,
  rememberReading,
  rememberSection,
  rubyCycle,
  save,
  selectStage,
  stageRef,
  studied,
  toast,
  uiState,
} from "../stores/progressStore.js";
import {
  audio,
  audioState,
  autoButton,
  bindVoiceDialog,
  clearAudioCaches,
  draftVoices,
  playCurrent,
  preferences,
  previewClips,
  sceneIds,
  setVoices,
  showVoices,
  stopSound,
  toggleAudio,
  voices,
} from "../stores/audioStore.js";
import { followLine, turnPage } from "./pagination.js";
import { clearLine, inspectLine, selectBreakdownChunk } from "./breakdown.js";
import {
  advanceCourse,
  afterGroupAnswer,
  courseIndex,
  groupIndex,
  groupTest,
  learnNext,
  wordExamples,
} from "./studyFlow.js";
import {
  openStudyTool,
  selectPattern,
  selectSentence,
  syncListening,
} from "./readerViews.js";
import { checkDrill, moveDrillTile } from "./drills.js";
import { grade, startFlash } from "./flashcards.js";
import { recordAnswer, startQuiz } from "./quizEngine.js";
import { checkpoint, go, render } from "./renderer.js";


function readerKeys(e) {
  const appEl = $("#app");
  if (!appEl) return;
  if (
    uiState.route === "train" &&
    e.code === "Enter" &&
    e.keyCode !== 229 &&
    !e.isComposing &&
    !e.repeat &&
    !document.querySelector("dialog[open]") &&
    !e.target.closest("button,a")
  ) {
    e.preventDefault();
    appEl
      .querySelector('[data-do="drill-check"],[data-do="drill-next"]')
      ?.click();
    return;
  }
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.repeat ||
    e.target.closest("input,textarea,select,[contenteditable=true]") ||
    document.querySelector("dialog[open]") ||
    !appEl.classList.contains("study")
  )
    return;
  if (e.key === "?") {
    const studyDialog = $("#study-dialog");
    if (studyDialog) {
      studyDialog.innerHTML =
        '<div class="tool-window"><div class="voice-title"><h2 id="tool-name">键盘快捷键</h2><button class="voice-close" data-do="dismiss-tool">' +
        icon("close") +
        '</button></div><div class="scene-tips"><p>空格　播放或停止　　　Enter　继续</p><p>← →　切换句子或词卡　　1–4　选择答案</p><p>F　释义或原文　　R　假名　　T　译文</p><p>S　收藏　　Esc　返回　　⌘ K　查词　　?　快捷键</p></div></div>';
      studyDialog.showModal();
    }
    return;
  }
  const code = e.code,
    list = appEl.querySelector(".scene-lines[data-scene]");
  const index =
    uiState.chosenLine?.j ??
    (list
      ? [...list.children].findIndex(
          (row) =>
            row.getBoundingClientRect().bottom >
            list.getBoundingClientRect().top + 8,
        )
      : 0);
  const find = (sel) => appEl.querySelector(sel),
    act = (id) => find('[data-do="' + id + '"]');
  let target;
  if (code === "Escape") {
    if (uiState.chosenLine) clearLine();
    else if (act("close-reading")) act("close-reading").click();
    else if (find(".flowhead .back")) find(".flowhead .back").click();
    else return;
  } else if (code === "KeyS") {
    target =
      find(
        ".sentence-save button,.detail-pane:not([hidden]) .detail-actions [data-do^='star:']",
      ) ||
      (find(".word-card")
        ? find('.round[data-do^="star:w"]')
        : find('.flowhead [data-do^="star:"]'));
  } else if (code === "KeyF")
    target = act("flip") || act("reveal") || act("script");
  else if (code === "KeyR") target = act("ruby");
  else if (code === "KeyT") target = act("trans");
  else if (code === "Space") {
    if (audioState.activeAudio) stopSound();
    else if (list)
      target = list.children[Math.max(0, index)]?.querySelector(
        '[data-do^="audio:"]',
      );
    else
      target =
        act("hear") ||
        find('.word-card [data-do^="audio:"],.panel [data-do^="audio:"]');
  } else if (code === "Enter") {
    if (
      e.target.closest("a,button,summary") &&
      e.target.matches(":focus-visible")
    )
      return;
    target =
      act("next") ||
      act("learn:1") ||
      act("grade:1") ||
      act("start-section") ||
      act("section-listen") ||
      act("section-reply") ||
      act("section-grammar") ||
      act("hear") ||
      find(".story-next .primary");
  } else if (/^Digit[1-4]$/.test(code)) {
    target = act("answer:" + (+code.slice(-1) - 1));
  } else if (["ArrowLeft", "ArrowRight"].includes(code)) {
    const right = code === "ArrowRight";
    if (list && !e.target.closest(".glossary")) {
      stopSound();
      inspectLine(
        Math.max(
          0,
          Math.min(list.children.length - 1, index + (right ? 1 : -1)),
        ),
      );
    } else if (act("hear")) target = act(right ? "seek-next" : "seek-prev");
    else return;
  } else return;
  if (target) target.click();
  e.preventDefault();
}

export function bindGlobalEvents() {
  const appEl = $("#app");
  const studyDialog = $("#study-dialog");
  const indexDialog = $("#index-dialog");
  const voiceDialog = $("#voice-dialog");

  bindVoiceDialog();

  const backupBtn = $("#backup-button");
  if (backupBtn) {
    backupBtn.onclick = () =>
      HiyoriCore.showBackups($("#backup-dialog"), progress, toast);
  }

  if (studyDialog) {
    studyDialog.addEventListener("close", () => {
      studyDialog.replaceChildren();
      stopSound();
    });
    studyDialog.onclick = (e) => {
      if (e.target === studyDialog) studyDialog.close();
    };
  }

  if (indexDialog) {
    indexDialog.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) e.currentTarget.close();
    });
  }

  // Click dialogue line to inspect breakdown; click chunk tabs if not handled by Vue
  appEl?.addEventListener("click", (e) => {
    const chunkBtn = e.target.closest(".detail-pane [data-chunk]");
    if (chunkBtn && uiState.chosenLine) {
      selectBreakdownChunk(+chunkBtn.dataset.chunk);
      return;
    }
    const line = e.target.closest(".scene-lines[data-scene] .dialogline");
    if (!line || e.target.closest("button") || window.getSelection()?.toString())
      return;
    const k = e.target.closest("[data-token]")?.dataset.token;
    inspectLine(
      [...line.parentElement.children].indexOf(line),
      k == null ? -1 : +k,
    );
  });

  // Dictation form submit
  appEl?.addEventListener("submit", (e) => {
    if (!e.target.closest(".dictate")) return;
    e.preventDefault();
    const l = uiState.listening,
      src = l.lines[l.index][0],
      input = e.target.querySelector("input").value;
    const ok = Drills.accepts(
      { answer: plain(src), also: [Drills.reading(src)] },
      input,
    );
    e.target.nextElementSibling.textContent = ok
      ? "正确，试着跟读一遍。"
      : "和原句有差异，可以重听或查看原文。";
    if (ok) activity();
  });

  // Unified data-do click dispatcher
  document.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-do]");
    if (el?.getAttribute("aria-disabled") === "true") return;
    if (!el) return;
    const [action, id] = el.dataset.do.split(":"),
      n = Number(id);
    switch (action) {
      case "rule-page":
        N5Study.turnRule(n);
        break;
      case "sheet-ruby":
      case "sheet-reset":
      case "sheet-pick":
      case "sheet-speak":
      case "sheet-retry":
      case "sheet-next":
      case "sheet-back":
      case "sheet-done":
        N5Study.act(action, n);
        break;
      case "topic-page":
      case "topic-pick":
      case "topic-submit":
      case "topic-reset":
        N5Study.topicAct(action, id);
        break;
      case "tile-in":
      case "tile-out":
        moveDrillTile(el, n, action === "tile-in");
        break;
      case "drill-skip":
      case "drill-check":
        checkDrill(action === "drill-skip");
        break;
      case "drill-hint":
        toast(uiState.drill.qs[uiState.drill.idx].hint);
        break;
      case "drill-next":
        uiState.drill.idx++;
        uiState.drill.used = [];
        stopSound();
        render(false);
        break;
      case "drill-again":
        uiState.drill = null;
        render(false);
        break;
      case "drill-retry":
        uiState.drill = HiyoriCore.retryDrill(uiState.drill);
        render(false);
        break;
      case "voices":
        showVoices();
        break;
      case "audition":
        toggleAudio(["demo"], draftVoices().speed, "style-" + id);
        break;
      case "preview":
        toggleAudio(
          previewClips(uiState.scene).slice(0, 2),
          draftVoices().speed,
          id,
        );
        break;
      case "close-voices":
        voiceDialog?.close();
        break;
      case "stage":
        stopSound();
        selectStage(n);
        uiState.stageDialogOpen = false;
        $("#stage-dialog")?.close();
        if (
          ![
            "home",
            "lessons",
            "topics",
            "grammar",
            "words",
            "practice",
          ].includes(uiState.route)
        )
          go("home");
        else {
          uiState.query = "";
          render();
        }
        break;
      case "scope":
        filterRef.value = id;
        render(false);
        break;
      case "try-focus":
        go("quiz/focus/" + id);
        break;
      case "start-scene":
        go("listen/" + uiState.scene);
        break;
      case "audio":
        toggleAudio(id.split(","));
        break;
      case "scene-audio":
        toggleAudio(previewClips(uiState.scene));
        break;
      case "slow":
        toggleAudio(sceneIds(n), 0.75);
        break;
      case "dialog":
        toggleAudio(sceneIds(n));
        break;
      case "star": {
        const at = db.stars.indexOf(id);
        if (at < 0) db.stars.push(id);
        else db.stars.splice(at, 1);
        save();
        if (uiState.route === "saved") render(false);
        document
          .querySelectorAll('[data-do="star:' + id + '"]')
          .forEach((button) => {
            button.classList.toggle("on", at < 0);
            button.setAttribute("aria-pressed", String(at < 0));
            button.setAttribute("aria-label", at < 0 ? "取消收藏" : "收藏");
          });
        toast(at < 0 ? "已加入收藏" : "已取消收藏");
        break;
      }
      case "kt":
        uiState.kType = n;
        render(false);
        break;
      case "kg":
        uiState.kGroup = n;
        render(false);
        break;
      case "kana": {
        const key = id + "-" + uiState.kType;
        if (!db.heard.includes(key)) db.heard.push(key);
        el.classList.add("heard");
        activity();
        toggleAudio([id]);
        break;
      }
      case "loop-tools":
        uiState.listening.tools = !uiState.listening.tools;
        syncListening();
        break;
      case "write-line":
        uiState.listening.write = !uiState.listening.write;
        syncListening();
        if (uiState.listening.write) appEl?.querySelector(".dictate input")?.focus();
        break;
      case "repeat":
      case "pause-gap": {
        stopSound();
        const key = action === "repeat" ? "repeat" : "gap";
        readerSettings[key] = uiState.listening[key] = n;
        rememberReading();
        syncListening();
        break;
      }
      case "loop-a":
      case "loop-b":
      case "loop-clear": {
        stopSound();
        const l = uiState.listening;
        if (action === "loop-a") {
          l.from = l.index;
          if (l.to < l.index) l.to = null;
        }
        if (action === "loop-b") {
          l.to = l.index;
          if (l.from > l.index) l.from = null;
        }
        if (action === "loop-clear") l.from = l.to = null;
        syncListening();
        break;
      }
      case "seek":
      case "seek-prev":
      case "seek-next":
        stopSound();
        selectSentence(
          action === "seek"
            ? n
            : uiState.listening.index + (action === "seek-next" ? 1 : -1),
        );
        syncListening();
        break;
      case "pace":
        stopSound();
        uiState.listening.slow = !uiState.listening.slow;
        syncListening();
        break;
      case "hear":
      case "chain": {
        const { ids, index, slow, repeat, gap, from, to } = uiState.listening;
        if (ids.includes(audioState.activeClip)) stopSound();
        else {
          const section =
            action === "hear"
              ? [ids[index]]
              : ids.slice(
                  from ?? (to == null ? index : 0),
                  to == null ? ids.length : to + 1,
                );
          toggleAudio(
            Array(repeat).fill(section).flat(),
            slow ? 0.75 : voices.speed,
            "",
            false,
            gap,
          );
        }
        break;
      }
      case "script":
        uiState.showScript = !uiState.showScript;
        syncListening();
        break;
      case "trans":
        uiState.showTrans = !uiState.showTrans;
        if (uiState.listening) syncListening();
        else {
          readerSettings.translation = uiState.showTrans;
          rememberReading();
          render(false);
        }
        break;
      case "ruby":
        if (appEl?.querySelector("[data-scene]")) {
          const next = rubyCycle.indexOf(readerSettings.mode) + 1;
          readerSettings.mode = rubyCycle[next % rubyCycle.length];
          rememberReading();
          uiState.showRuby = readerSettings.mode !== 3;
        } else uiState.showRuby = !uiState.showRuby;
        render(false);
        break;
      case "auto-read":
        audioState.autoRead = audioState.blocked || !audioState.autoRead;
        audioState.blocked = false;
        try {
          localStorage.setItem(
            "hiyori-auto",
            audioState.autoRead ? "on" : "off",
          );
        } catch {}
        stopSound();
        el.outerHTML = autoButton();
        playCurrent(true);
        break;
      case "clear-line":
        clearLine();
        break;
      case "locate": {
        const box = appEl?.querySelector(".scene-lines");
        stopSound();
        const line = box?.children[n];
        if (line) {
          followLine(box, line);
          line.classList.add("current");
          el.parentElement.classList.add("linked");
        }
        break;
      }
      case "spoken":
      case "reply":
      case "tips":
        openStudyTool(action, n);
        break;
      case "dismiss-tool":
        studyDialog?.close();
        break;
      case "turn":
        turnPage(n, el);
        break;
      case "pattern":
        selectPattern(n);
        break;
      case "story":
      case "story-slow":
        toggleAudio(
          storyClips(n),
          action === "story" ? voices.speed : 0.75,
        );
        break;
      case "passage":
      case "passage-slow":
        toggleAudio(
          passageClips(n),
          action === "passage" ? voices.speed : 0.75,
        );
        break;
      case "open-reading":
      case "close-reading":
        uiState.previewReading = action === "open-reading";
        stopSound();
        render(false);
        break;
      case "section-reply":
      case "section-reading":
      case "section-grammar":
      case "section-listen":
      case "start-section": {
        const i = +uiState.part,
          section = nextGroup(i),
          b = groupSession(i);
        stopSound();
        if (uiState.listening) platform.stop();
        uiState.listening = null;
        rememberSection(i);
        if (action === "start-section") b.quiz = groupTest(i, section);
        else b.phase = action.slice("section-".length);
        if (action === "section-listen") {
          for (const g of sections[i][section].grammar)
            if (!db.points.includes(g)) db.points.push(g);
        }
        activity();
        render(false);
        if (appEl) appEl.scrollTop = 0;
        break;
      }
      case "course-index": {
        if (indexDialog) {
          indexDialog.innerHTML = courseIndex(n);
          indexDialog.showModal();
        }
        break;
      }
      case "open-index": {
        if (indexDialog) {
          indexDialog.innerHTML = groupIndex(+uiState.part);
          indexDialog.showModal();
          indexDialog
            .querySelectorAll(".related")
            [nextGroup(+uiState.part)]?.scrollIntoView({ block: "nearest" });
        }
        break;
      }
      case "close-index":
        indexDialog?.close();
        break;
      case "group":
        indexDialog?.close();
        stopSound();
        if (uiState.listening) platform.stop();
        uiState.listening = null;
        uiState.browsingSection = { i: +uiState.part, n };
        uiState.previewReading = false;
        uiState.showTrans = false;
        uiState.showRuby = true;
        render(false);
        if (appEl) appEl.scrollTop = 0;
        break;
      case "reveal":
        groupSession(+uiState.part).flip = true;
        save();
        render(false);
        break;
      case "learn":
        learnNext(+uiState.part, n === 1);
        break;
      case "flip":
        uiState.flash.flip = true;
        render(false);
        break;
      case "grade":
        grade(n);
        break;
      case "new-flash":
        startFlash(uiState.arg);
        render(false);
        break;
      case "retry-flash":
        uiState.flash = {
          ...uiState.flash,
          ids: [...uiState.flash.again],
          idx: 0,
          flip: false,
          again: [],
        };
        render(false);
        break;
      case "answer":
        recordAnswer(n);
        appEl
          ?.querySelector('[data-do="next"]')
          ?.scrollIntoView({ block: "nearest" });
        break;
      case "next": {
        const z = uiState.quiz;
        if (z && z.answers[z.idx] !== undefined) {
          if (z.type === "group") {
            afterGroupAnswer(+uiState.part);
            break;
          }
          z.idx++;
          if (uiState.arg === "read" && uiState.part !== "" && LESSONS[uiState.part]) {
            const i = +uiState.part;
            if (z.idx === z.qs.length) {
              const completesMain =
                studied(i) &&
                !finished(i) &&
                stageRef.value === owners.l[i] &&
                nextUnit() === i;
              if ((!episodes(i).length || studied(i)) && !db.done.includes(i))
                db.done.push(i);
              delete db.sessions["q" + uiState.part];
              delete db.sessions["f" + uiState.part];
              if (completesMain) advanceCourse(i);
            } else db.sessions["q" + uiState.part] = z;
            save();
          }
          stopSound();
          if (z.idx === z.qs.length && uiState.arg === "daily") {
            db.daily[z.date].completed = true;
            save();
          }
          render(false);
        }
        break;
      }
      case "more-review":
        startQuiz("revisit");
        render();
        break;
      case "wrong":
        if (uiState.arg === "wrong") {
          startQuiz("wrong");
          render(false);
        } else go("quiz/wrong");
        break;
    }
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", readerKeys);
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.isComposing || e.target.closest("input,textarea"))
      return;
    if (
      ["ArrowLeft", "ArrowRight"].includes(e.code) &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !document.querySelector("dialog[open]") &&
      (appEl?.querySelector(".example-deck") || e.target.closest(".glossary"))
    ) {
      e.preventDefault();
      turnPage(e.code === "ArrowLeft" ? -1 : 1, e.target);
      return;
    }
    if (
      uiState.route !== "flash" ||
      e.repeat ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      document.querySelector("dialog[open]") ||
      e.target.closest("input,textarea,summary")
    )
      return;
    const key = e.code;
    if (!["Space", "ArrowLeft", "ArrowRight"].includes(key)) return;
    if (key === "Space" && e.target.closest("button,a")) return;
    const target =
      key === "Space"
        ? appEl?.querySelector('[data-do="reveal"],[data-do="flip"]')
        : appEl?.querySelector(
            key === "ArrowRight"
              ? '[data-do="learn:1"],[data-do="grade:1"]'
              : '[data-do="learn:0"],[data-do="grade:0"]',
          );
    if (!target) return;
    e.preventDefault();
    target.click();
  });

  window.addEventListener("pagehide", checkpoint);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      checkpoint();
      clearAudioCaches();
      wordExamples.clear();
      resetCourseCaches();
      releaseLevels(stageRef.value);
      stopSound();
    }
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      rememberLevel();
      const nextVoices = preferences();
      setVoices(nextVoices);
      audio.volume = nextVoices.volume / 100;
      render(false);
    }
  });
  window.addEventListener("hashchange", () => {
    if (voiceDialog?.open) voiceDialog.close();
    render();
  });

  // Japanese lookup auto-annotator
  const japaneseObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") annotateJapanese(record.target);
      else for (const node of record.addedNodes) annotateJapanese(node);
    }
  });
  japaneseObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
