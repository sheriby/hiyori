import { ref } from "vue";
import type { Router } from "vue-router";
import type { SlashlessHashHistory } from "./hashHistory";

const MAX_STACK = 50;
const navStack = ref<string[]>([]);

function normalizePath(raw: string): string {
  const trimmed = String(raw || "").trim();
  const withSlash = trimmed.startsWith("/") ? trimmed : "/" + trimmed;
  const cleaned = withSlash.replace(/\/+$/, "");
  if (!cleaned || cleaned === "/") return "/home";
  return cleaned;
}

export function attachNavHistory(
  router: Router,
  history: SlashlessHashHistory,
): void {
  history.listen((to, _from, info) => {
    const target = normalizePath(to);
    if (info.delta < 0) {
      const steps = Math.min(
        Math.abs(info.delta),
        Math.max(0, navStack.value.length - 1),
      );
      if (steps > 0) navStack.value.splice(navStack.value.length - steps, steps);
      if (navStack.value.length === 0) navStack.value.push(target);
      else navStack.value[navStack.value.length - 1] = target;
    }
  });

  router.afterEach((to) => {
    const path = normalizePath(to.fullPath);
    if (navStack.value.length === 0) {
      navStack.value = [path];
      return;
    }
    if (history.state?.replaced) {
      navStack.value[navStack.value.length - 1] = path;
      return;
    }
    if (navStack.value[navStack.value.length - 1] === path) {
      return;
    }
    if (
      navStack.value.length >= 2 &&
      navStack.value[navStack.value.length - 2] === path
    ) {
      navStack.value.pop();
      return;
    }
    navStack.value.push(path);
    if (navStack.value.length > MAX_STACK) {
      navStack.value.splice(0, navStack.value.length - MAX_STACK);
    }
  });
}

export function previousRoutePath(): string | null {
  return navStack.value.length > 1
    ? navStack.value[navStack.value.length - 2]
    : null;
}

export function labelForRoutePath(path: string): string {
  const norm = normalizePath(path);
  const seg = norm.split("/")[1] || "home";
  const labels: Record<string, string> = {
    home: "首页",
    voices: "首页",
    lessons: "课程",
    roadmap: "课程",
    topics: "专题",
    kana: "五十音",
    words: "词库",
    grammar: "语法手册",
    vocab: "词汇书",
    practice: "练习",
    saved: "收藏",
    dictionary: "词典",
    sources: "来源说明",
    point: "语法详情",
    lesson: "课文",
    listen: "听力",
    guide: "整理",
    topic: "专题",
    flash: "词卡",
    quiz: "测验",
    train: "练习",
    dojo: "活用特训",
    "kana-lab": "五十音诊所",
  };
  return labels[seg] || "上一页";
}

export function resolveBackTarget(
  fallbackPath: string,
  fallbackLabel: string,
): { href: string; label: string } {
  const prev = previousRoutePath();
  if (prev) {
    return {
      href: prev.replace(/^\/+/, "") || "home",
      label: labelForRoutePath(prev),
    };
  }
  return {
    href: normalizePath(fallbackPath).replace(/^\/+/, "") || "home",
    label: fallbackLabel,
  };
}

export function goBackOr(router: Router, fallbackPath: string): void {
  if (navStack.value.length > 1) {
    router.back();
  } else {
    router.replace(normalizePath(fallbackPath));
  }
}
