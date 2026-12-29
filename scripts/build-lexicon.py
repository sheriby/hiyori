"""python3 scripts/build-lexicon.py /path/to/tomoshi-dict-open.db"""
import hashlib, json, gzip, sqlite3, re, sys, tempfile, shutil
from pathlib import Path

src = Path(sys.argv[1])
with src.open('rb') as f:
    h = hashlib.sha256()
    for chunk in iter(lambda: f.read(1<<20), b''):
        h.update(chunk)
    if h.hexdigest() != '86d95f8f0760ce6cc8505c467c6b5613010a3ba8a0ea4c9e9427eb521f0e29bc':
        raise ValueError("Expected Tomoshi 2026-11-16")
out = Path(__file__).resolve().parents[1] / 'lexicon' / 'ja-zh.sqlite.gz'
def encode(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def kana(s):
    return ''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s)
def pos(s):
    for prefix,tag in [('Ichidan','一段动词'),('Godan','五段动词'),('suru','サ变动词'),('Kuru','カ变动词'),('transitive','他动词'),('intransitive','自动词'),('noun or participle','名词'),('noun','名词'),('adjectival nouns','な形容词'),('adjective (keiyoushi)','い形容词'),('adverb','副词'),('auxiliary verb','助动词'),('particle','助词'),('prefix','前缀'),('suffix','后缀'),('pronoun','代词'),('conjunction','接续词'),('expressions','惯用表达'),('interjection','感叹词'),('counter','量词'),('numeric','数词'),('pre-noun','连体词')]:
        if s.startswith(prefix): return tag
    return ''
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'dict.db'
    db=sqlite3.connect(path)
    db.executescript('''
    pragma journal_mode=off;
    pragma synchronous=off;
    create table words(id integer primary key,word text,kana text,level text,rank integer,senses text,variants text);
    create table terms(term text,id integer,kind integer,primary key(term,id,kind)) without rowid;
    create table notes(id integer primary key,info text);
    create table contrast(cn text primary key,summary text,ids text) without rowid;
    create table kanji(literal text primary key,info text) without rowid;
    ''')
    data=sqlite3.connect(src.as_uri()+'?mode=ro',uri=True)
    missing=0
    for key,raw,level,rank,common in data.execute('select id,data,level,rank,is_common from entries left join vocab_jlpt on vocab_jlpt.entry_id=id left join freq_rank f on f.entry_id=id'):
        e=json.loads(raw)
        readings=[k['text'] for k in e['kana']]
        ks=[k['text'] for k in e['kanji']]
        kana_only=not ks or any('rarely used' in x for x in e['kanji'][0]['info']) or 'word usually written using kana alone' in e['senses'][0]['misc']
        word=readings[0] if kana_only else ks[0]
        forms=list(dict.fromkeys(ks+readings))
        terms={(kana(t),key,0) for t in forms}
        senses=[]
        for s in e['senses']:
            zh='；'.join(g['text'] for g in s['glosses'] if g['lang']=='zho' and g['text'].strip())
            if not zh:
                missing+=1
                continue
            tags=list(dict.fromkeys(filter(None,map(pos,s['pos']))))
            senses.append([zh,' · '.join(tags)])
            clean_zh=re.sub(r'（[^）]*）|\([^)]*\)','',zh)
            for t in re.split('[；，、;]',clean_zh):
                t=t.strip()
                if 0<len(t)<=14: terms.add((t,key,1))
        if not senses: continue
        db.execute('insert into words values (?,?,?,?,?,?,?)',(key,word,readings[0],level,rank or (60000 if common else 999999),encode(senses),encode(forms)))
        db.executemany('insert into terms values(?,?,?)',terms)
    for key,raw in data.execute('select entry_id,data from word_relations_analysis'):
        d=json.loads(raw)
        db.execute('insert into notes values(?,?)',(key,encode([d.get('summary'),[[x['word'],x.get('formality'),x['note']] for x in d['items']]])))
    for cn,summary,items in data.execute('select cn,summary,items from cn_contrast'):
        db.execute('insert into contrast values(?,?,?)',(cn,summary,encode([int(x['entry_id']) for x in json.loads(items) if str(x.get('entry_id')).isdigit()])))
    for k,raw in data.execute('select literal,data from kanji'):
        d=json.loads(raw)
        db.execute('insert into kanji values(?,?)',(k,encode([d.get('on'),d.get('kun'),d.get('stroke_count')])))
    db.commit()
    print('words, senses without Chinese:',db.execute('select count(*) from words').fetchone(),missing,flush=True)
    db.close()
    with path.open('rb') as f,out.open('wb') as dest,gzip.GzipFile(filename='',mode='wb',compresslevel=5,fileobj=dest,mtime=0) as gz:
        shutil.copyfileobj(f,gz)
