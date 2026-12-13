// Both sessions retain their questions until the learner leaves the result.
function showResult(panel, session, training) {
  const actions = panel.querySelector(".actions");
  if (!actions || !session) return;
  const total = session.qs.length;
  panel.classList.add("session-result");
  if (!total) {
    panel.querySelector(".en")?.remove();
    if (training) actions.querySelector("[data-do=drill-again]")?.remove();
    actions.firstElementChild?.classList.add("primary");
    return;
  }
  const errors = [];
  session.qs.forEach((q, i) => {
    const answer = training ? q.answer : q.ans;
    const input = training ? q.input : session.answers[i];
    if (training ? q.ok : answer === input) return;
    const prompt = q.mode === "order" ? q.hint : q.stem;
    const clip = q.clip || (q.w != null ? "w" + q.w : "");
    errors.push(`<article>
      <div><span>${pad(i + 1)}</span><strong>${mixedText(prompt)}</strong>${clip ? aud(clip, "重听") : ""}</div>
      <p>${input ? `<del>${esc(input)}</del> → ` : ""}<b>${mixedText(answer)}</b></p>
      ${q.why ? `<small>${mixedText(answerExplanation(q))}</small>` : ""}
    </article>`);
  });
  const correct = total - errors.length;
  const summary = document.createElement("div");
  summary.className = "session-summary";
  summary.innerHTML = `<div class="score-ring" style="--score:${correct / total * 100}%">
    <strong>${correct}<small> / ${total}</small></strong></div>
    <h2>${errors.length ? "练习完成" : "全部答对"}</h2>
    ${errors.length ? `<details open><summary>错题回顾 · ${errors.length}</summary>${errors.join("")}</details>` : ""}`;
  const retry = actions.querySelector("[data-do=drill-retry]");
  if (retry) {
    actions.querySelector(".primary")?.classList.remove("primary");
    retry.classList.add("primary");
  }
  const wrong = actions.querySelector("[data-do=wrong]");
  if (wrong) {
    wrong.textContent = "全部错题重练";
    if (!errors.length || actions.querySelectorAll(".primary").length > 1)
      wrong.classList.remove("primary");
  }
  if (!actions.querySelector(".primary"))
    actions.lastElementChild?.classList.add("primary");
  panel.replaceChildren(summary, actions);
}
