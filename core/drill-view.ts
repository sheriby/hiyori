import { isWordInput, type Drill } from "./drill";

interface DrillView {
  header: string;
  label: string;
  destination: string;
  modes: Record<string,string>;
  btn(label: string, action: string, kind?: string): string;
  link(label: string, destination: string): string;
  aud(id: string, label?: string): string;
  esc(text: string): string;
  passageText(text: string): string;
  mixedText(text: string): string;
  storyExample(id: number): string;
}

export function renderDrill(d: Drill, view: DrillView) {
  const {header, label, destination, modes, btn, link, aud, esc, passageText, mixedText, storyExample} = view;
  const q = d.qs[d.idx];
  if (!q)
    return `<div class="narrow">${header}<div class="panel studybox"><h2>${d.qs.length ? "答对 " + d.score + " / " + d.qs.length : "暂时没有到期训练"}</h2><div class="actions center">${d.qs.some((x) => x.ok === false) ? btn("重练错题", "drill-retry") : ""}${btn("再来一组", "drill-again", "primary")}${link(label, destination)}</div></div></div>`;
  const answered = q.ok != null;
  const parts = q.mode === "order" ? q.tiles : [];
  const tiles = (ids: number[], pick: "in" | "out") =>
    ids
      .map(
        (k) =>
          `<button lang="ja" data-do="tile-${pick}:${k}" ${answered ? 'aria-disabled="true"' : ""}>${passageText(parts[k])}</button>`,
      )
      .join("");
  const controls =
    q.mode === "order"
      ? `<div class="tiles placed">${tiles(d.used, "out")}</div><div class="tiles">${tiles(
          Array.from(parts.keys()).filter((k) => !d.used.includes(k)),
          "in",
        )}</div>`
      : `<input lang="ja" class="drill-input" aria-label="输入答案" value="${esc(q.input || "")}" placeholder="${q.mode === "particle" ? "输入助词" : isWordInput(q) ? "输入罗马音或日语" : "输入日语或假名"}" autocomplete="off" spellcheck="false" ${answered ? "readonly" : ""}>`;
  return `<div class="narrow">${header}<div class="progresslabel"><span>${modes[q.mode]}</span><span>${d.idx + 1} / ${d.qs.length}</span></div><div class="progressbar"><i style="width:${(100 * (d.idx + 1)) / d.qs.length}%"></i></div>
 <section class="panel drill"><h2>${mixedText(q.stem)} ${q.mode === "hear" ? aud("w" + q.w, "再听一次") : ""}</h2>
 ${q.hint && q.mode !== "recall" ? "<p>" + esc(q.hint) + "</p>" : ""}
 ${controls}
 ${answered ? `<div class="drill-result" data-correct="${q.ok}"><b>${q.ok ? "正确" : "参考答案"}　${passageText(q.answer)}</b>${isWordInput(q) ? aud("w" + q.w) : ""}<p>${mixedText(q.why)}</p>${isWordInput(q) ? storyExample(q.w) : ""}</div><div class="actions center">${btn("继续", "drill-next", "primary")}</div>` : `<div class="actions center">${q.mode === "recall" ? btn("提示", "drill-hint") : ""}${btn("不会", "drill-skip")}${btn("检查", "drill-check", "primary")}</div>`}</section></div>`;
}
