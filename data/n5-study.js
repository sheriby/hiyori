// Browsing a lesson does not advance the study bookmark.
const N5Study = (() => {
  const pointUrl = (i,n) => stepUrl(i,2)+"/"+n;
  let preview,current;
  function section(){
    return route==="point"?Number(location.hash.split("/")[3]||0):Number(part||0);
  }
  function page(title,body,actions,controls=""){
    const {i,n,session}=current;
    const tabs=episodes(i).map((s,k)=>link(s.label,route==="point" && k<4?pointUrl(i,k):"lesson/"+i+"/"+k,n===k?"chosen":"")).join("");
    return `<div class="narrow lesson-sheet" data-study-title="${title}">
      ${session?"":'<div class="chapter-bar"><div class="story-tabs">'+tabs+'</div></div>'}
      ${controls}<div class="sheet-body">${body}</div>
      <div class="actions sheet-footer">${actions}</div></div>`;
  }
  const table=rows=>rows.length?'<table>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join("")+'</tr>').join("")+'</table>':"";
  function grammar(i,n,session){
    const s=episodes(i)[n];
    const index=session?session.ruleIndex:Number(location.hash.split("/")[4]);
    const k=Number.isInteger(index)&&s.rules[index]?index:0;
    const rule=s.rules[k];
    current={i,n,session,k};
    const slider=s.rules.length<2?"":'<div class="rule-slider" role="group" aria-label="本节语法点">'+
      s.rules.map(({tab},j)=>`<button data-do="rule-page:${j}" data-no-lookup aria-pressed="${j===k}">${esc(tab)}</button>`).join("")+'</div>';
    const [lead,...notes]=rule.notes;
    const [form,...intro]=lead.split("　");
    const heading=intro.length?form:rule.tab;
    const explanation=intro.length?intro.join("　"):lead;
    const topics=k===0?s.topics:[];
    const source=s.lines[rule.source];
    const body=`<section class="lesson-rule">
      <div class="rule-main"><div class="panel-head"><h2>${mixedText(heading)}</h2>${rule.g==null?"":star("g"+rule.g)}</div>
      ${!i&&!n&&!k?'<details><summary>发音入门</summary>'+table(N5_WARMUP)+'</details>':""}
      <p>${mixedText(explanation)}</p>${table(rule.table)}
      ${[...notes,...topics].map(t=>'<p class="rule-note">'+mixedText(t)+'</p>').join("")}
      ${source?`<div class="rule-source"><div class="rule-example"><div lang="ja">${passageText(source[0],[rule.phrase])}</div>
        ${aud("s"+(6*i+n)+"-"+rule.source,"重听课文")}<small>${esc(source[1])}</small></div></div>`:""}
      </div><div class="rule-examples">${rule.examples.map(([jp,zh],j)=>
        `<div class="rule-example"><div lang="ja">${passageText(jp)}</div>
        ${aud("e"+(6*i+n)+"-"+k+"-"+j,"朗读例句")}<small>${esc(zh)}</small></div>`).join("")}</div></section>`;
    const back=session?btn("回到课文","section-reading"):link("回到课文","lesson/"+i+"/"+n);
    const next=k+1<s.rules.length?btn(esc(s.rules[k+1].tab)+icon("arrow"),"rule-page:"+(k+1),"primary")
      :session?btn("本节盲听"+icon("arrow"),"section-listen","primary")
      :link("本节盲听"+icon("arrow"),"listen/"+i+"/"+n,"btn primary");
    return page("精讲",body,back+next,slider);
  }
  function turnRule(index){
    const {i,n,k,session}=current;
    if(index===k||!episodes(i)[n].rules[index]) return;
    stopSound();
    if(session){
      session.ruleIndex=index;
      rememberSection(i);
      activity();
    }else history.replaceState(history.state,"","#"+pointUrl(i,n)+"/"+index);
    render(false);
  }
  function materials(blocks,rubyOn=showRuby){
    return blocks.map(({headings,lines})=>'<section class="source-note" data-reading-source>'+
      headings.map(h=>'<h3>'+esc(h)+'</h3>').join("")+
      lines.map(jp=>'<div lang="ja">'+passageText(jp,[],rubyOn)+'</div>').join("")+'</section>').join("");
  }
  function review(s,answers){
    return s.tasks.map((q,k)=>{
      const pick=answers[k], correct=q.answer===pick;
      return `<section class="lesson-rule"><h3>${pad(k+1)}　${esc(q.ask)}</h3>
        <p class="${correct?"sheet-right":"sheet-wrong"}">${correct?"答对了":"你的选择　"+esc(q.options[pick])}</p>
        <strong>正确答案　${esc(q.options[q.answer])}</strong><p>${mixedText(q.why)}</p></section>`;
    }).join("");
  }
  function exercise(i,n,session){
    const s=episodes(i)[n];
    if(preview?.hash!==location.hash) preview={hash:location.hash};
    const state=(session||preview).work??={step:0,answers:[]};
    current={i,n,state,session};
    const {step,answers}=state;
    const forward=label=>btn(label+icon("arrow"),"sheet-next","primary");
    const reset=btn("重新练习","sheet-reset");
    const finish=session?btn("完成本节","sheet-done","primary"):n===4?link("口语接话"+icon("arrow"),"lesson/"+i+"/5","btn primary"):link("整课测验","quiz/read/"+i,"btn primary");
    if(n===4){
      const blocks=s.sources.map(({start,headings},j)=>({headings,lines:s.lines.slice(start,s.sources[j+1]?.start).map(row=>row[0])}));
      const original=materials(blocks,state.ruby??showRuby);
      const ref='<div class="sheet-reference"><details class="sheet-ref"><summary>查看原文</summary></details><div class="sheet-sources">'+original+'</div></div>';
      if(!step) return page("阅读课文",original,btn((state.ruby??showRuby)?"隐藏假名":"显示假名","sheet-ruby")+forward("阅读理解"));
      if(step>s.tasks.length) return page("阅读精讲",ref+'<div class="sheet-task">'+review(s,answers)+'</div>',reset+finish);
      const q=s.tasks[step-1];
      const body=ref+`<div class="sheet-task"><p class="sheet-count">阅读理解　${step} / ${s.tasks.length}</p>
        <h2>${esc(q.ask)}</h2>${translation(q)}<div class="sheet-choices">${q.options.map((label,k)=>
          `<button data-do="sheet-pick:${k}" class="choice" aria-pressed="${answers[step-1]===k}"><b>${"ABCD"[k]}</b><span data-no-lookup>${esc(label)}</span></button>`).join("")}</div></div>`;
      return page("阅读理解",body,btn(step===1?"阅读课文":"上一题","sheet-back")+
        (answers[step-1]==null?"":forward(step===s.tasks.length?"阅读精讲":"下一题")));
    }
    const q=s.tasks[step],j=step*2;
    const line=(k,name)=>`<div class="turn-prompt"><strong>${esc(name)}</strong><div lang="ja">${passageText(s.lines[k][0])}</div>
      ${aud("s"+(6*i+n)+"-"+k,"听"+name)}</div>`;
    const body=`<div class="turn-context"><p class="sheet-count">口语接话　${step+1} / ${s.tasks.length}</p>${line(j,q.role)}</div>
      <div class="sheet-task"><h2>${esc(q.task)}</h2>
      ${state.open?line(j+1,"参考答法")+'<p>'+esc(q.zh)+'</p>':'<div class="turn-gap">请用日语接话</div>'}</div>`;
    return page("口语接话",body,!state.open?forward("查看答法"):btn("再练一次","sheet-retry")+(step===s.tasks.length-1?finish:forward("下一轮")));
  }
  const translation=q=>q.askZh?'<details><summary>查看题意</summary>'+esc(q.askZh)+'</details>':"";
  function act(action,value){
    const {i,n,state,session}=current;
    stopSound();
    if(action==="sheet-done")finishSection(i,n);
    else {
      if(action==="sheet-ruby")state.ruby=!(state.ruby??showRuby);
      if(action==="sheet-reset")Object.assign(state,{step:0,answers:[],open:false});
      if(action==="sheet-pick")state.answers[state.step-1]=value;
      if(action==="sheet-retry")state.open=false;
      if(action==="sheet-back")state.step--;
      if(action==="sheet-next"){
        if(n===5&&!state.open)state.open=true;
        else {state.step++;state.open=false;}
      }
      if(session){
        session.phase=n===5?"reply":!state.step?"reading":state.step>episodes(i)[n].tasks.length?"grammar":"comprehension";
        rememberSection(i);
      }
    }
    if(session)activity();
    render(false);
  }
  return {grammar,turnRule,materials,translation,exercise,act,pointUrl,section,leave(){preview=null;}};
})();
