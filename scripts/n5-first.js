// First lesson editorial build. Direct browsing never advances the study bookmark.
const FirstLesson = (() => {
  const sections = RADIO_COURSE[0].sections;
  const pointUrl = n => stepUrl(0,2) + "/" + n;
  let preview, current;
  function section() {
    return route === "point" ? Number(location.hash.split("/")[3] || 0) : Number(part || 0);
  }
  function tabs(n) {
    return '<div class="chapter-bar"><div class="story-tabs">' + sections.map((s,k) =>
      link(s.label, route === "point" && k<4 ? pointUrl(k) : "lesson/0/"+k, n===k?"chosen":"")
    ).join("") + '</div></div>';
  }
  function page(n, session, title, body, actions, controls="") {
    return `<div class="narrow lesson-sheet" data-study-title="${title}">
      ${session ? "" : tabs(n)}
      ${controls}<div class="sheet-body">${body}</div>
      <div class="actions sheet-footer">${actions}</div></div>`;
  }
  function grammar(n,session) {
    const s=sections[n];
    const index = session ? session.ruleIndex : Number(location.hash.split("/")[4]);
    const k = Number.isInteger(index) && s.rules[index] ? index : 0;
    const rule = s.rules[k];
    current={n,session,k};
    const slider = '<div class="rule-slider" role="group" aria-label="本节语法点">' +
      s.rules.map(({tab},i)=>`<button data-do="rule-page:${i}" data-no-lookup aria-pressed="${i===k}">${esc(tab)}</button>`).join("")+'</div>';
    function example([jp,zh],term,id) {
      return `<div class="rule-example"><div lang="ja">${passageText(jp,[term])}</div>
        ${aud(id,"朗读例句")}<small>${esc(zh)}</small></div>`;
    }
    const body = `<section class="lesson-rule">
      <div class="rule-main"><div class="panel-head"><h2>${mixedText(rule.form)}</h2>${rule.grammar==null?"":star("g"+rule.grammar)}</div>
      <h3>${esc(rule.title)}</h3>
      <p>${mixedText(rule.body)}</p>
      <div class="rule-source">${example(s.lines[rule.line],rule.hit,"s"+n+"-"+rule.line)}</div></div>
      <div class="rule-examples">${rule.examples.map((row,i)=>example(row,row[2],"example-"+n+"-"+k+"-"+i)).join("")}</div>
      <p class="rule-note">${mixedText(rule.note)}</p>
      </section>`;
    const back = session ? btn("回到课文","section-reading") : link("回到课文","lesson/0/"+n);
    const next = k+1<s.rules.length ? btn(esc(s.rules[k+1].tab)+icon("arrow"),"rule-page:"+(k+1),"primary")
      : session ? btn("本节盲听"+icon("arrow"),"section-listen","primary")
      : link("本节盲听"+icon("arrow"),"listen/0/"+n,"btn primary");
    return page(n,session,"精讲",body,back+next,slider);
  }
  function turnRule(index) {
    const {n,k,session}=current;
    if (index===k || !sections[n].rules[index]) return;
    stopSound();
    if (session) {
      session.ruleIndex=index;
      rememberSection(0);
      activity();
    } else {
      history.replaceState(history.state,"","#"+pointUrl(n)+"/"+index);
    }
    render(false);
    const sheet=app.querySelector(".lesson-rule");
    if (sheet && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      sheet.animate([{opacity:0.45},{opacity:1}],{duration:160,easing:"ease-out"});
  }
  // Each source starts at a line in the canonical text. Unlabelled prose needs no metadata.
  function materials(s, rubyOn=showRuby) {
    const blocks=s.sources?.length ? s.sources : [{start:0}];
    return blocks.map(({start,title,time},k)=>{
      const end=blocks[k+1]?.start ?? s.lines.length;
      const label=[title,time].filter(Boolean).map(esc).join("　");
      const heading=label ? '<h3>'+label+'</h3>' : "";
      return '<section class="source-note" data-reading-source>'+heading+
        s.lines.slice(start,end).map(([jp])=>'<div lang="ja">'+passageText(jp,[],rubyOn)+'</div>').join("")+'</section>';
    }).join("");
  }
  function schedule(rows) {
    return '<section class="turn-schedule"><h3>凛的手账　今天</h3>' +
      rows.map(([time,event,place]) =>
        `<div lang="ja"><time>${esc(time)}</time><span>${passageText(event)}</span><span>${passageText(place)}</span></div>`
      ).join("") + '</section>';
  }
  function choices(q,pick,graded) {
    return '<div class="sheet-choices">'+q.options.map((label,k)=>{
      const grade = graded && k===pick ? (k===q.answer ? " correct" : " incorrect") : "";
      return `<button data-do="sheet-pick:${k}" class="choice${grade}" aria-pressed="${pick===k}" ${graded?"disabled":""}>
        <b>${"ABC"[k]}</b><span data-no-lookup>${esc(label)}</span>${grade?(k===q.answer?icon("check"):"×"):""}</button>`;
    }).join("")+'</div>';
  }
  function review(s,answers) {
    return s.questions.map((q,k)=>{
      const pick=answers[k], correct=q.answer===pick;
      return `<section class="lesson-rule"><h3>${pad(k+1)}　${esc(q.ask)}</h3>
        <p class="${correct?"sheet-right":"sheet-wrong"}">${correct?"答对了":"你的选择　"+esc(q.options[pick])}</p>
        <strong>正确答案　${esc(q.options[q.answer])}</strong>
        <div class="source-note" lang="ja">${[q.evidence].flat().map(j=>passageText(s.lines[j][0])).join("<br>")}</div>
        <p>${mixedText(q.why[q.answer])}</p></section>`;
    }).join("");
  }
  function exercise(n,session) {
    const s=sections[n];
    if (preview?.hash!==location.hash) preview={hash:location.hash};
    const state=(session || preview).work ??= {step:0, answers:[]};
    current={state,n,session};
    const {step,answers}=state;
    const forward=label=>btn(label+icon("arrow"),"sheet-next","primary");
    const reset=btn("重新练习","sheet-reset");
    if (n===4) {
      const original=materials(s,state.ruby ?? showRuby);
      const ref='<div class="sheet-reference"><details class="sheet-ref"><summary>查看原文</summary></details><div class="sheet-sources">'+original+'</div></div>';
      if (!step) return page(n,session,"阅读课文",original,
        btn((state.ruby ?? showRuby)?"隐藏假名":"显示假名","sheet-ruby")+forward("阅读理解"));
      if (step>s.questions.length) {
        const end=session ? btn("完成本节","sheet-done","primary") : link("口语接话"+icon("arrow"),"lesson/0/5","btn primary");
        return page(n,session,"阅读精讲",ref+'<div class="sheet-task">'+review(s,answers)+'</div>',reset+end);
      }
      const q=s.questions[step-1];
      const body=ref+`<div class="sheet-task"><p class="sheet-count">阅读理解　${step} / ${s.questions.length}</p>
        <h2>${esc(q.ask)}</h2>`+choices(q,answers[step-1],false)+'</div>';
      return page(n,session,"阅读理解",body,btn(step===1?"阅读课文":"上一题","sheet-back")+
        (answers[step-1]==null?"":forward(step===s.questions.length?"阅读精讲":"下一题")));
    }
    const j=s.turns[step], q=s.questions[step], pick=answers[step];
    const answered=pick!=null, last=step===s.turns.length-1;
    const line=(k,name,avatar)=>`<div class="turn-prompt">
      <img alt="${name}" src="assets/avatar-${avatar}.svg"><div lang="ja">${passageText(s.lines[k][0])}</div>
      ${aud("s5-"+k,"听"+name+"的台词")}</div>`;
    let body=`<div class="turn-context"><p class="sheet-count">你是凛　${step+1} / ${s.turns.length}</p>
      ${q.schedule ? schedule(s.schedule) : ""}${line(j,"美绪","mio")}</div><div class="sheet-task">
      <h2>${esc(q.ask)}</h2>`;
    if (!state.open) body+='<div class="turn-gap"><img alt="凛" src="assets/avatar-rin.svg">请用日语接话</div>';
    else body+=choices(q,pick,answered);
    let actions=state.open?"":forward("查看选项");
    if (answered) {
      const correct=pick===q.answer;
      body+=`<p role="status" class="${correct?"sheet-right":"sheet-wrong"}">${correct?"正确":"再试一次"}　${mixedText(q.why[pick])}</p>`;
      if (correct) {
        body+=line(j+1,"凛","rin");
        if (last) body+=line(j+2,"美绪","mio");
      }
      actions=!correct ? btn("重新接话","sheet-retry","primary") : !last ? forward("下一轮") :
        reset+(session?btn("完成本节","sheet-done","primary"):link("整课测验","quiz/read/0","btn primary"));
    }
    return page(n,session,"口语接话",body+"</div>",actions);
  }
  function act(action,value) {
    const {n,state,session}=current;
    const k=n===4?state.step-1:state.step;
    stopSound();
    if (session) rememberSection(0);
    if (action==="sheet-done") {
      finishSection(0,n);
    } else {
      if (action==="sheet-ruby") state.ruby=!(state.ruby ?? showRuby);
      if (action==="sheet-reset") Object.assign(state,{step:0,answers:[],open:false});
      if (action==="sheet-pick") state.answers[k]=value;
      if (action==="sheet-retry") state.answers[k]=null;
      if (action==="sheet-back") state.step--;
      if (action==="sheet-next") {
        if (n===5 && !state.open) state.open=true;
        else { state.step++; state.open=false; }
      }
      if (session) session.phase=n===5?"reply":!state.step?"reading":state.step>sections[n].questions.length?"grammar":"comprehension";
    }
    if (session) activity();
    render(false);
    const pane=app.querySelector(".sheet-body");
    const task=pane?.querySelector(".sheet-task");
    if (task && n===5 && action==="sheet-pick") task.scrollTop=task.scrollHeight;
    if (pane && n===5 && action==="sheet-pick") pane.scrollTop=pane.scrollHeight;
  }
  return {grammar,turnRule,materials,schedule,exercise,act,pointUrl,section,leave(){preview=null;}};
})();
