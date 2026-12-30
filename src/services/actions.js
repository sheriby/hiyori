// Global Event Dispatcher, Keyboard Shortcuts, Lifecycle Handlers, and Japanese Auto-Annotator.
import { $, annotateJapanese } from "../utils/text.js";
import {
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
  groupSession,
  nextGroup,
  platform,
  readerSettings,
  rememberLevel,
  rememberReading,
  rememberSection,
  rubyCycle,
  save,
  selectStage,
  snoozeBacklog,
  stageRef,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import {
  audio,
  audioState,
  autoButton,
  bindVoiceStorageSync,
  clearAudioCaches,
  closeVoiceDialog,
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
} from "../stores/useAudioStore.ts";
import { followLine } from "../utils/dom.ts";
import { turnPage } from "./pagination.js";
import { clearLine, inspectLine, selectBreakdownChunk } from "./breakdown.js";
import {
  afterGroupAnswer,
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
import {
  advanceQuiz,
  groupTest,
  recordAnswer,
  startQuiz,
} from "../features/quiz/quizLogic.js";
import { checkpoint, go, render } from "./renderer.js";

const OBSERVER_SKIP_SELECTOR = "#toast, .toast, .dictate, .pitch-accent";
const SEARCH_INPUT_SELECTOR =
  ".catalog-search input, .vb-search-input, .saved-search input, .lex-top input, .wg-search input";
let eventsBound = false;

function isVisibleEl(el) {
  if (!el || el.hidden) return false;
  if (el.style?.display === "none") return false;
  return el.offsetParent !== null || getComputedStyle(el).display !== "none";
}

function findVisible(root, selector) {
  for (const el of root.querySelectorAll(selector)) {
    if (isVisibleEl(el)) return el;
  }
  return null;
}

function isEditableTarget(target) {
  if (!target || typeof target !== "object") return false;
  const tag = String(target.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest?.("input,textarea,select,[contenteditable]"));
}

export function findVisibleSearchInput(root) {
  if (!root?.querySelectorAll) return null;
  for (const el of root.querySelectorAll(SEARCH_INPUT_SELECTOR)) {
    if (
      el &&
      !el.disabled &&
      !el.hidden &&
      el.offsetParent !== null &&
      typeof el.getBoundingClientRect === "function" &&
      el.getBoundingClientRect().width > 0
    ) {
      return el;
    }
  }
  return null;
}

export function readerKeys(e) {
  if (e.defaultPrevented) return;
  const appEl = $("#app");
  if (!appEl) return;

  // Global Backspace browser-back guard outside editable fields.
  if (
    e.key === "Backspace" &&
    !e.isComposing &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !isEditableTarget(e.target)
  ) {
    e.preventDefault();
    return;
  }

  // Drill route Enter shortcut (works even when focus rests on order tiles or disabled buttons).
  if (
    uiState.route === "train" &&
    e.code === "Enter" &&
    e.keyCode !== 229 &&
    !e.isComposing &&
    !e.repeat &&
    !document.querySelector("dialog[open]") &&
    (!e.target?.closest?.("button,a") ||
      e.target?.closest?.('[data-do^="tile-"], [aria-disabled="true"]'))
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
    e.keyCode === 229 ||
    e.repeat ||
    isEditableTarget(e.target) ||
    document.querySelector("dialog[open]")
  )
    return;

  // Global "/" instant search focus across catalog, vocab book, saved, and dictionary pages.
  if (e.key === "/") {
    const searchInput = findVisibleSearchInput(appEl);
    if (searchInput) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select?.();
    }
    return;
  }

  // Paged example-deck / glossary horizontal navigation (also works outside study surfaces).
  if (
    !appEl.classList.contains("study") &&
    ["ArrowLeft", "ArrowRight"].includes(e.code) &&
    (appEl.querySelector(".example-deck") || e.target?.closest?.(".glossary"))
  ) {
    e.preventDefault();
    turnPage(e.code === "ArrowLeft" ? -1 : 1, e.target);
    return;
  }

  if (!appEl.classList.contains("study")) return;

  if (e.key === "?") {
    uiState.studyDialog = { tool: "keys" };
    e.preventDefault();
    return;
  }

  // KanaLabView owns its own 1-4 / Enter / Space / R quiz keyboard controls.
  if (uiState.route === "kana-lab") return;

  const code = e.code;
  const list = appEl.querySelector(".scene-lines[data-scene]");
  const index =
    uiState.chosenLine?.j ??
    (list
      ? [...list.children].findIndex(
          (row) =>
            row.getBoundingClientRect().bottom >
            list.getBoundingClientRect().top + 8,
        )
      : 0);
  const find = (sel) => appEl.querySelector(sel);
  const act = (id) => find('[data-do="' + id + '"]');
  let target;

  if (code === "Escape") {
    if (uiState.chosenLine) clearLine();
    else if (act("close-reading")) act("close-reading").click();
    else if (find(".flowhead .back")) find(".flowhead .back").click();
    else if (find(".narrow > .back")) find(".narrow > .back").click();
    else return;
  } else if (code === "KeyS") {
    target =
      find(
        ".sentence-save button,.detail-pane:not([hidden]) .detail-actions [data-do^='star:']",
      ) ||
      (find(".word-card")
        ? find(
            '.word-card .round[data-do^="star:"], .panel-head .round[data-do^="star:"]',
          )
        : find('.flowhead [data-do^="star:"]'));
  } else if (code === "KeyF") {
    target = act("flip") || act("reveal") || act("script");
  } else if (code === "KeyR") {
    target = act("ruby");
  } else if (code === "KeyT") {
    target = act("trans");
  } else if (code === "KeyG") {
    target = findVisible(
      appEl,
      '[data-shortcut="shadow-toggle"]:not(:disabled)',
    );
    if (!target) return;
  } else if (code === "KeyL") {
    target = findVisible(appEl, '[data-shortcut="loop-toggle"]:not(:disabled)');
    if (!target) return;
  } else if (code === "Space") {
    if (uiState.route === "flash" && !e.target?.closest?.("button,a")) {
      const flipBtn = act("reveal") || act("flip");
      if (flipBtn) {
        flipBtn.click();
        e.preventDefault();
        return;
      }
    }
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
    if (uiState.route === "dojo") return;
    if (
      e.target?.closest?.("a,button,summary") &&
      e.target?.matches?.(":focus-visible")
    )
      return;
    // Priority 1: in-page Check / Cloze / Quiz next buttons (never eject from embedded check).
    target =
      findVisible(
        appEl,
        '.gp-next-q, .cloze-next-row .primary, [data-do="next"]',
      ) ||
      act("learn:1") ||
      act("grade:1") ||
      act("rate:3") ||
      act("start-section") ||
      act("section-listen") ||
      act("section-reply") ||
      act("section-grammar") ||
      act("hear") ||
      find(".story-next .primary");
  } else if (/^Digit[1-4]$/.test(code)) {
    const digit = Number(code.slice(-1));
    const rateBtn = find(".word-card")
      ? findVisible(appEl, `[data-do="rate:${digit}"]:not(:disabled)`)
      : null;
    if (rateBtn && rateBtn.getAttribute("aria-disabled") !== "true") {
      target = rateBtn;
    } else {
      const choiceIdx = digit - 1;
      let opt = act("answer:" + choiceIdx);
      if (!opt) {
        const embedded = appEl.querySelectorAll(
          ".gp-q-opts .gp-opt:not(:disabled), .sheet-choices .choice:not(:disabled)",
        );
        opt = embedded[choiceIdx] || null;
      }
      if (opt) {
        const closedOral = opt.closest("details.oral-options:not([open])");
        if (closedOral) {
          closedOral.open = true;
          e.preventDefault();
          return;
        }
        if (!opt.disabled && opt.getAttribute("aria-disabled") !== "true") {
          target = opt;
        }
      }
    }
  } else if (["ArrowLeft", "ArrowRight"].includes(code)) {
    const right = code === "ArrowRight";
    if (uiState.route === "flash" && find(".word-card")) {
      target = right
        ? act("learn:1") || act("grade:1") || act("rate:3")
        : act("learn:0") ||
          act("grade:0") ||
          act("rate:1") ||
          act("reveal") ||
          act("flip");
      if (!target) return;
    } else if (list && !e.target?.closest?.(".glossary")) {
      stopSound();
      inspectLine(
        Math.max(
          0,
          Math.min(list.children.length - 1, index + (right ? 1 : -1)),
        ),
      );
    } else if (act("hear")) {
      target = act(right ? "seek-next" : "seek-prev");
    } else if (
      appEl.querySelector(".example-deck") ||
      e.target?.closest?.(".glossary")
    ) {
      e.preventDefault();
      turnPage(right ? 1 : -1, e.target);
      return;
    } else return;
  } else return;

  if (target) target.click();
  e.preventDefault();
}

export function bindGlobalEvents() {
  if (eventsBound) return;
  eventsBound = true;

  const appEl = $("#app");

  bindVoiceStorageSync();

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

  // Unified data-do click dispatcher
  document.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-do]");
    if (el?.getAttribute("aria-disabled") === "true") return;
    if (!el) return;
    const [action, id] = el.dataset.do.split(":"),
      n = Number(id);
    switch (action) {
      case "tile-in":
      case "tile-out":
        if (uiState.drill) moveDrillTile(el, n, action === "tile-in");
        break;
      case "drill-skip":
      case "drill-check":
        if (uiState.drill) checkDrill(action === "drill-skip");
        break;
      case "drill-hint": {
        const hint = uiState.drill?.qs?.[uiState.drill.idx]?.hint;
        if (hint) toast(hint);
        break;
      }
      case "drill-next":
        if (!uiState.drill) break;
        uiState.drill.idx++;
        uiState.drill.used = [];
        stopSound();
        render(false);
        break;
      case "drill-again":
        stopSound();
        uiState.drill = null;
        render(false);
        break;
      case "drill-retry":
        if (!uiState.drill) break;
        stopSound();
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
        closeVoiceDialog();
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
            "vocab",
            "guide",
            "practice",
            "dojo",
            "kana-lab",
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
        if (!uiState.listening) break;
        uiState.listening.tools = !uiState.listening.tools;
        syncListening();
        break;
      case "write-line":
        if (!uiState.listening) break;
        uiState.listening.write = !uiState.listening.write;
        syncListening();
        if (uiState.listening.write)
          appEl?.querySelector(".dictate textarea")?.focus();
        break;
      case "repeat":
      case "pause-gap": {
        if (!uiState.listening) break;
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
        const l = uiState.listening;
        if (!l) break;
        stopSound();
        if (action === "loop-a") {
          l.from = l.index;
          if (l.to != null && l.to < l.index) l.to = null;
        }
        if (action === "loop-b") {
          l.to = l.index;
          if (l.from != null && l.from > l.index) l.from = null;
        }
        if (action === "loop-clear") l.from = l.to = null;
        syncListening();
        break;
      }
      case "seek":
      case "seek-prev":
      case "seek-next":
        if (!uiState.listening) break;
        stopSound();
        selectSentence(
          action === "seek"
            ? n
            : uiState.listening.index + (action === "seek-next" ? 1 : -1),
        );
        syncListening();
        break;
      case "pace":
        if (!uiState.listening) break;
        stopSound();
        uiState.listening.slow = !uiState.listening.slow;
        syncListening();
        break;
      case "hear":
      case "chain": {
        if (!uiState.listening) break;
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
        if (!el.dataset.vueManaged) el.outerHTML = autoButton();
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
        uiState.studyDialog = null;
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
      case "course-index":
        uiState.indexDialog = { mode: "course", lesson: n };
        break;
      case "open-index":
        uiState.indexDialog = { mode: "group", lesson: +uiState.part };
        break;
      case "close-index":
        uiState.indexDialog = null;
        break;
      case "group":
        uiState.indexDialog = null;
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
      case "reveal": {
        const session = groupSession(+uiState.part);
        if (!session) break;
        session.flip = true;
        save();
        render(false);
        break;
      }
      case "learn":
        learnNext(+uiState.part, n);
        break;
      case "snooze-due":
        snoozeBacklog();
        render(false);
        break;
      case "flip":
        if (!uiState.flash) break;
        uiState.flash.flip = true;
        render(false);
        break;
      case "grade":
        if (!uiState.flash) break;
        grade(n);
        break;
      case "new-flash":
        startFlash(uiState.arg);
        render(false);
        break;
      case "retry-flash":
        if (!uiState.flash) break;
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
        if (!uiState.quiz || el.closest(".gp-q-opts, .sheet-choices")) break;
        recordAnswer(n);
        break;
      case "next":
        if (el.closest(".gp-q-stage, .cloze-next-row")) break;
        advanceQuiz(afterGroupAnswer);
        break;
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
      case "weak-target":
        if (uiState.arg === "weak-target") {
          startQuiz("weak-target");
          render(false);
        } else go("quiz/weak-target");
        break;
    }
  });

  // Unified keyboard shortcut handler
  document.addEventListener("keydown", readerKeys);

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

  // Japanese lookup auto-annotator (skips toast, dictation, and pitch accent containers)
  const shouldSkipAnnotation = (node) => {
    const el = node?.nodeType === 1 ? node : node?.parentElement || null;
    return Boolean(el?.closest?.(OBSERVER_SKIP_SELECTOR));
  };
  const japaneseObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") {
        if (!shouldSkipAnnotation(record.target)) annotateJapanese(record.target);
      } else {
        for (const node of record.addedNodes) {
          if (!shouldSkipAnnotation(node)) annotateJapanese(node);
        }
      }
    }
  });
  japaneseObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
