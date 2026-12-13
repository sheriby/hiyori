// Loaded only in the local editorial build, before passages derives the card examples.
const draftAudio = (() => {
  const text = line => line.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
  const forms = {47:"行き",108:"押し",135:"終わ",146:"帰り",149:"書い",214:"来ま",370:"だれ",384:"使い",601:"みなさん",670:"わたし"};
  const focus = [
    [["リンです","ですか","ここは"],["放送の","リンさんも"],["ね。"],["ですよ"]],
    [["どこ"],["どれ"],["この"],["じゃありません"]],
    [["だれの"],["ギターも","ピアノと"],["上手"],["赤だ"]],
    [["ます","ません"],["に"],["から","まで"],["ます","ません"]],
  ];
  const titles = ["初めての放送","放送室はどこですか","新しい仲間","放課後の約束"];
  const splits = [
    [7,"放送は/八時からです。/場所は/放送室です。"],
    [3,"昼休みに/放送室まで/お願いします。"],
    [4,"文章の担当は、/教室で/原稿の確認を。"],
    [2,"リン　木曜日は/十二時二十五分まで/掃除です。"],
  ];
  const spoken = [
    [5,5,"では、まず、どこに行きますか。","「じゃあ」和「では」都能接着上文往下说。朋友之间问「行く？」时，句尾上扬。"],
    [11,1,"いいえ、まだ朝だけです。","「ううん」是熟人之间的否定回答，「だけ」表示只有。"],
    [13,1,"いいえ、姉です。","「姉だよ」是对朋友说明那是自己的姐姐。礼貌地回答用「姉です」。"],
    [19,3,"掃除は何時に終わりますか。","对朋友问「終わるの？」时语气上扬。礼貌地问用「終わりますか」。"],
  ];
  // Chrome fills the voice list asynchronously after the first request.
  globalThis.speechSynthesis?.getVoices();
  const clips = new Map();
  const options = q => [q.options[q.answer], ...q.options.filter((_,k)=>k!==q.answer)];
  for (const [i,unit] of RADIO_COURSE.entries()) {
    N5_SPOKEN[i] = spoken[i];
    clips.set("s"+spoken[i][0]+"-"+(90+spoken[i][1]),spoken[i][2]);
    const first = unit.sections[0], q = first.questions[0];
    const term = focus[i][0][0], row = first.lines.findIndex(([jp])=>text(jp).includes(term));
    N5_LESSONS[i] = [unit.title,titles[i],first.grammar[0],first.lines,q.ask,options(q),q.why[q.answer]];
    N5_CUES[i] = [row,term,first.rules[0].body ?? first.rules[0][1]];
    FOCUS[i] = [row,term, [["ミオです","先生です"],["だれ","いつ"],["だれが","どこで"],["ました","ません"]][i]];
    N5_LISTEN[i] = [q.ask,options(q),q.why[q.answer]];
    first.lines.forEach(([jp],j)=>clips.set("l"+i+"-"+j,jp));
    const used = new Set();
    for (const [n,s] of unit.sections.entries()) {
      const id = i*6+n;
      const lines = s.lines.map(([jp,zh],j)=>{
        const hits = {};
        for (const w of s.words) {
          const surface = [N5_WORDS[w][0],forms[w]].find(t => t && text(jp).includes(t));
          if (surface) hits[w]=surface;
        }
        clips.set("s"+id+"-"+j,jp);
        if (n<4) clips.set("p"+(i*4+n)+"-"+j,jp);
        const heading = i!==0 && s.sources?.find(([start])=>start===j);
        return [heading ? "【"+heading[1]+"】"+jp : jp,zh,hits];
      });
      const rules = s.rules.map(r=>r.form ? r.form+"　"+r.body : r[0]+"　"+r[1]);
      const story = STORIES[id] = {
        title:s.title, label:s.label, note:"", tip:s.preview,
        focus:focus[i][n] || [], lines,
        roles:lines.map((_,j)=> (j+(s.first==="美绪"?1:0))%2 ? "美绪":"凛"),
        tasks:s.questions, listen:s.listen, extensions:s.extensions,
      };
      for (const word of s.extensions || []) clips.set("extra-"+word.id,word.example[0]);
      story.turns = story.roles.map(name=>name==="凛"?0:1);
      FIRST_GLOSS[id] = s.gloss.split("｜").map((t,k)=>{
        const [word,zh]=t.split("　");
        const [jp,kana]=word.replace("）","").split("（");
        const reading = kana || jp;
        const w = N5_WORDS.findIndex(([form,sound])=>form===jp && sound===reading);
        const clip = w<0 ? "term-"+id+"-"+k : "w"+w;
        if (w<0) clips.set(clip,reading);
        return [jp,reading,zh||"",undefined,clip];
      });
      if (n<4) {
        const words = [...s.words,...unit.extra.slice(n*3,n*3+3)].filter(w=>{
          if (used.has(w)) return false;
          used.add(w);
          return true;
        });
        PLAN[i][n]=[words,s.grammar];
        story.tip = rules.join("　") + (n===0 ? "　"+unit.topic.slice(1).join("") : "");
        if (i===0) {
          story.tip=s.preview;
          s.rules.forEach((rule,k)=>rule.examples.forEach(([jp],j)=>clips.set("example-"+n+"-"+k+"-"+j,jp)));
        }
      } else if (i===0) {
        story.reading=n===4;
        story.taskTitle=story.reading?"阅读精讲":"口语接话";
        story.prompts=s.turns;
        story.schedule=s.schedule;
      } else if (s.sources) {
        story.reading=true;
        story.split=splits[i];
        story.explanation=rules.join("　");
      } else {
        story.cue=s.questions[0].ask.replace(/^你是[凛美绪]+[。，]/,"");
        story.reply=[s.pause-1,story.cue];
        story.speech=rules.join("　");
      }
      if (s.listen) clips.set("draft"+id,s.listen.lines.map(([jp])=>jp).join("　"));
    }
  }
  let active, cancelWait;
  const localVoice = () => globalThis.speechSynthesis?.getVoices()
    .find(v=>v.localService && /^ja\b/i.test(v.lang));
  return {
    stop() {
      cancelWait?.();
      if (!active) return;
      active=null;
      speechSynthesis.cancel();
    },
    play(id,rate,audio,wait=true) {
      if (!clips.has(id)) return false;
      const local = localVoice();
      if (!local && wait && globalThis.speechSynthesis) {
        const retry = () => {
          cancelWait();
          this.play(id,rate,audio,false);
        };
        const ready = () => { if (localVoice()) retry(); };
        const timer = setTimeout(retry,2000);
        speechSynthesis.addEventListener("voiceschanged",ready);
        cancelWait = () => {
          clearTimeout(timer);
          speechSynthesis.removeEventListener("voiceschanged",ready);
          cancelWait = null;
        };
        return true;
      }
      if (!local) {
        stopSound();
        toast("新稿尚未配音，试听需要本机日语语音");
        return true;
      }
      const utterance = new SpeechSynthesisUtterance(clips.get(id).replace(/\{[^|{}]+\|([^{}]+)\}/g,"$1"));
      active=utterance;
      utterance.voice=local;
      utterance.lang="ja-JP";
      utterance.rate=rate;
      utterance.volume=voices.volume/100;
      for (const [event,handler] of [["onstart",audio.onplaying],["onend",audio.onended],["onerror",audio.onerror]]) {
        utterance[event]=e=>{
          if (active!==utterance) return;
          if (event!=="onstart") active=null;
          handler(e);
        };
      }
      speechSynthesis.speak(utterance);
      return true;
    }
  };
})();
