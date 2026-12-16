# 日和课程资料

N5 至 N2 的词汇、语法条目及日语例句参考 [OpenJLPT](https://github.com/evanclan/OpenJLPT)。日和修订了部分词形，补充中文词义、语法讲解及译文，改编数据按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。分级供学习参考。

N3 与 N2 词条根据 JMdict ID 匹配 [Tomoshi 开放词典](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) 的简体中文释义，择取常用义项，并作缩写、修订和补充。Tomoshi 的释义基于 EDRDG 的 JMdict，并采用模型辅助翻译与校对，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。N3 与 N2 的校园短片和动画工作室系列为原创会话。

N5《星川アニメ部》为原创故事。N4 的原创对话参考日本国际交流基金《彩》的生活主题，课文页附相应的 [入门](https://www.irodori.jpf.go.jp/starter/pdf.html)、[初级 1](https://www.irodori.jpf.go.jp/elementary01/pdf.html) 或 [初级 2](https://www.irodori.jpf.go.jp/elementary02/pdf.html) 教材和原声链接。

五十音的 104 个片段（`assets/voices/0/k*-*.mp3`）来自 WEB JAPANESE BOOKS 的 [Minimum Japanese 第二版（2022）](https://webjapanese.com/archives/6539)，原作者标注 CC BY-SA。日和从该站 `/sound/50/` 获取录音，裁剪静音、调整音量、转为单声道 MP3 。改编录音按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。文件名使用课程罗马音，ぢ、づ 对应 di、du，じ 对应 ji。

站内 N5 课程语音使用开源引擎 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) 合成（含按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享的 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) 语音模型）；其余等级与可选声线使用 [VOICEVOX](https://voicevox.hiroshiba.jp/)。

[官方模型与各角色使用条款](https://github.com/VOICEVOX/voicevox_vvm)

- VOICEVOX:四国めたん
- VOICEVOX:雨晴はう
- VOICEVOX:春日部つむぎ
- VOICEVOX:冥鳴ひまり
- VOICEVOX:玄野武宏
- VOICEVOX:もち子(cv 明日葉よもぎ)
- VOICEVOX:青山龍星

---

# NOTICE — Data Sources & Attribution

OpenJLPT is a **derived work**. It is assembled from the open sources below, plus original
content written for the project (the grammar dataset and the corrections file). Because it
incorporates data licensed under **CC BY-SA 4.0** (a share-alike license), the entire
OpenJLPT dataset is released under **CC BY-SA 4.0** (see `LICENSE`).

If you use OpenJLPT, you must:

1. Give appropriate credit to OpenJLPT **and** the upstream sources listed here.
2. Provide a link to the CC BY-SA 4.0 license.
3. Distribute any derivative dataset under CC BY-SA 4.0 (ShareAlike).

A line like this is enough:

> Contains data from [OpenJLPT](https://github.com/evanclan/OpenJLPT) (CC BY-SA 4.0), which uses
> JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.

## Sources

| Source | Used for | License | Link |
|---|---|---|---|
| **Jonathan Waller's JLPT Resources** (tanos.co.uk) | The **N5–N1 level assignments** for vocabulary and kanji, plus the English glosses for vocabulary. A verbatim snapshot is in `sources/waller/`. | CC BY | https://www.tanos.co.uk/jlpt/ |
| **JMdict** — Electronic Dictionary Research and Development Group (EDRDG) | Vocabulary `jmdict_id` and `pos`, verification and repair of readings, spellings and truncated glosses | CC BY-SA 4.0 | https://www.edrdg.org/jmdict/j_jmdict.html |
| **KANJIDIC2** — EDRDG | Kanji readings, meanings, stroke counts, grade, frequency, radical and name readings | CC BY-SA 4.0 | https://www.edrdg.org/wiki/KANJIDIC_Project.html |
| **Tatoeba** | Vocabulary example sentences (Japanese + English), found via Tatoeba's Japanese word index (the Tanaka Corpus "B lines") | CC BY 2.0 FR | https://tatoeba.org |
| **KanjiVG** (website only) | Stroke-order diagrams shown on the website's kanji pages; not included in the dataset | CC BY-SA 3.0 | https://kanjivg.tagaini.net/ |
| **OpenJLPT contributors** | Grammar points (explanations and example sentences), `sources/corrections/` | CC BY-SA 4.0 | this repository |

The EDRDG files (JMdict, KANJIDIC2) are the property of the Electronic Dictionary Research and
Development Group, and are used in conformance with the Group's
[licence](https://www.edrdg.org/edrdg/licence.html).

Example sentences from [Tatoeba](https://tatoeba.org) are licensed
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Each carries its Tatoeba
sentence ID (`tatoeba_id`), which links to the sentence and its contributors at
`https://tatoeba.org/sentences/show/<id>`. Combining CC BY material into this CC BY-SA 4.0
dataset is permitted, and attribution to Tatoeba is given here.

## Important note on JLPT levels

The Japan Foundation / JLPT organisation does **not** publish official N5–N1 vocabulary, kanji
or grammar lists. Vocabulary and kanji levels come from **Jonathan Waller's community-standard
lists**, which are widely used and reliable, but they are *unofficial approximations* of the
real (undisclosed) test content. KANJIDIC2's own `jlpt` field refers to the **pre-2010
four-level system (1–4)** and is intentionally **not** used for level assignment. Grammar
levels follow the consensus of common JLPT preparation materials.

## Data freshness

Per the EDRDG license, projects redistributing this data should keep it reasonably current.
OpenJLPT rebuilds from upstream monthly (`.github/workflows/update-data.yml`), and
`data/json/meta.json` records the upstream versions used.

## 日和离线日中词典

[Tomoshi 开放数据 v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) 的简体中文释义、同义词及中文选词辨析 © Y1Z，含模型辅助翻译，可能存在误译。词形、词性及排序基于 [EDRDG](https://www.edrdg.org/) 的 JMdict，汉字读音及笔画基于 KANJIDIC2。级别来自 [yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab)（Jonathan Waller / tanos.co.uk）。分级仅供参考。

日和选取 entries、freq_rank、vocab_jlpt、word_relations_analysis、cn_contrast 及 kanji 表，精简义项，翻译部分词性，重建日中索引。改编词库 lexicon/ja-zh.sqlite.gz 依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。下载上述发布包并用 zstd 解压后，在仓库根目录运行 `python3 scripts/build-lexicon.py /path/to/tomoshi-dict-open.db` 可重建。原库不包含例句，本站例句来自课程。
