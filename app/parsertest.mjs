import * as pdfjsLib from "pdfjs-dist";
import mammoth from "mammoth";
const workerUrl = "/assets/pdf.worker.min-yatZIOMy.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
const CN_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const TYPE_MAP = {
  判断: ["judge", "判断题"],
  单选: ["single", "单选题"],
  多选: ["multi", "多选题"],
  不定项: ["indefinite", "不定项选择题"],
  计算分析: ["calculation", "计算分析题"],
  计算: ["calculation", "计算分析题"],
  综合: ["comprehensive", "综合题"],
  简答: ["short", "简答题"],
  名词解释: ["short", "简答题"]
};
const SUBJECTS = [
  [/会计事务|中级会计实务|会计实务|实务/, "中级会计实务", "ACCT"],
  [/经济法/, "经济法", "ECON"],
  [/财务管理|财管/, "财务管理", "FIN"]
];
function detectSubject(name = "") {
  for (const [re, subject, code] of SUBJECTS) if (re.test(name)) return { subject, code };
  return { subject: "未分类", code: "OTHER" };
}
function cnToInt(raw) {
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  if (raw === "十") return 10;
  if (raw.startsWith("十")) return 10 + (CN_NUM[raw[1]] || 0);
  if (raw.endsWith("十")) return (CN_NUM[raw[0]] || 0) * 10;
  return CN_NUM[raw] || 0;
}
function detectChapter(fileName = "") {
  const m = /第\s*([0-9]+|[一二三四五六七八九十]+)\s*章/.exec(fileName);
  if (!m) return { no: 0, title: "" };
  let rest = fileName.slice(m.index + m[0].length).replace(/^[（(]?习题纯享[）)]?/, "").replace(/^[—\-–|]\s*/, "");
  let title = rest.replace(/[（(]习题纯享[）)]?\.(pdf|txt|md|docx)$/i, "").replace(/习题纯享\.(pdf|txt|md|docx)$/i, "").replace(/\.(pdf|txt|md|docx)$/i, "").replace(/^[—\-–|]\s*/, "").trim();
  if (title.endsWith("）") && (title.match(/（/g) || []).length < (title.match(/）/g) || []).length) title = title.slice(0, -1);
  return { no: cnToInt(m[1]), title: title || `第${m[1]}章` };
}
function tight(s) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) s = s.replace(new RegExp("(?<=[\\u4e00-\\u9fff])\\s+(?=[\\u4e00-\\u9fff])", "g"), "");
  s = s.replace(/\s+([，。；：、！？）】%％])/g, "$1");
  s = s.replace(/([（【])\s+/g, "$1");
  s = s.replace(new RegExp("(?<=[A-Za-z0-9])\\s+(?=[\\u4e00-\\u9fff])", "g"), "");
  s = s.replace(new RegExp("(?<=[\\u4e00-\\u9fff])\\s+(?=[A-Za-z0-9])", "g"), "");
  s = s.replace(new RegExp("(?<=\\d)\\s+(?=[%％])", "g"), "");
  return s.trim();
}
const NOISE = [
  /^\d{1,3}$/,
  /^第\s*\d+\s*页/,
  /^[-–—.\s]*\d{1,3}[-–—.\s]*$/,
  /^(网址|Website|website)\s*[:：]/,
  /^https?:\/\/\S*$/,
  /^www\.\S+\.\S+$/,
  /^学会计就到之了课堂$/,
  /^\d*\s*学会计就到之了课堂$/,
  /^第[一二三四五六七八九十\d]+章.{0,60}习题纯享/,
  /^第[一二三四五六七八九十\d]+章\s*$/
];
function cleanLines(text) {
  return String(text || "").split(/\r?\n/).map((l) => tight(l.replace(/\xa0/g, " "))).filter((l) => l && !NOISE.some((r) => r.test(l)));
}
const OPT = /^(?:([A-Fａ-ｆＡ-Ｆ])[.．、]\s*|（\s*([A-Fａ-ｆＡ-Ｆ])\s*）\s*|\(\s*([A-Fａ-ｆＡ-Ｆ])\s*\)\s*)(.*)$/;
const TAGBR = /^[（(【\[]\s*([^）)】\]]{1,20})\s*[）)】\]]\s*(.*)$/;
const TAG = /^(判断|单选|多选|不定项|计算分析|计算|综合|简答|名词解释)(?:题)?\s*[·•\-—:：]?\s*((?:19|20)\d{2})?(?:年)?\s*(改编|调整)?$/;
const ANS_TABLE = /^(\d{1,3})\s*[-~－—]\s*(\d{1,3})\s+(.+)$/;
const ANS_HEADS = /* @__PURE__ */ new Set(["参考答案", "答案与解析", "参考答案及解析", "答案详解"]);
const JUDGE_MAP = {
  "✓": "√",
  "✔": "√",
  对: "√",
  T: "√",
  TRUE: "√",
  Y: "√",
  YES: "√",
  是: "√",
  正确: "√",
  "✗": "×",
  "✘": "×",
  "╳": "×",
  错: "×",
  F: "×",
  FALSE: "×",
  N: "×",
  NO: "×",
  否: "×",
  错误: "×"
};
const Q_PATTERNS = [
  /^(\d{1,3})\s*[.．、]\s*(.*)$/,
  /^[（(]\s*(\d{1,3})\s*[）)]\s*(.*)$/,
  /^【\s*例\s*(\d{1,3})\s*】\s*(.*)$/,
  /^例\s*(\d{1,3})\s*[.．、:：]?\s*(.*)$/,
  /^第\s*(\d{1,3})\s*题\s*[.．、:：]?\s*(.*)$/,
  /^[Qq]\s*(\d{1,3})\s*[:：.．]\s*(.*)$/
];
function matchQuestion(line) {
  for (const re of Q_PATTERNS) {
    const m = re.exec(line);
    if (m) return { no: +m[1], text: m[2] };
  }
  return null;
}
const INLINE_OPT = /([A-Fａ-ｆＡ-Ｆ])\s*(?:[）)】\]]|[.．、:：])\s*/g;
function splitOptionSegments(text) {
  const marks = [];
  INLINE_OPT.lastIndex = 0;
  let m;
  while (m = INLINE_OPT.exec(text)) {
    const prev = m.index > 0 ? text[m.index - 1] : "";
    if (m.index === 0 || /[\s；;）)】\]（(【\[\u4e00-\u9fff]/.test(prev)) {
      marks.push({ idx: m.index, key: m[1].toUpperCase(), end: m.index + m[0].length });
    }
  }
  if (!marks.length) return null;
  const prefix = text.slice(0, marks[0].idx).trim();
  const options = marks.map((mk, i) => [mk.key, text.slice(mk.end, i + 1 < marks.length ? marks[i + 1].idx : text.length).trim()]);
  return { prefix, options };
}
const ANS_PATTERNS = [
  /^(\d{1,3})\s*[.．、]?\s*[【\[]?\s*(?:正确答案|参考答案|答案)\s*[】\]]?\s*[:：]?\s*(.*)$/,
  /^(\d{1,3})\s*[.．、]\s*([√✓✔×✗✘A-F]{1,6})\s*(.*)$/,
  /^(?:正确答案|参考答案|答案)\s*[:：]?\s*(\d{1,3})\s*[.．、]?\s*[:：]?\s*(.*)$/,
  /^(\d{1,3})\s*答\s*[:：]?\s*(.*)$/,
  /^(\d{1,3})\s*[.．、]\s*(.+)$/
];
function matchAnswer(line) {
  for (const re of ANS_PATTERNS) {
    const m = re.exec(line);
    if (m) return { no: +m[1], rest: (m[2] || "").trim(), extra: m[3] || "" };
  }
  return null;
}
function questionKey(q) {
  const stem = String(q.stem || "").replace(/[\s，。；：、（）()【】\[\]“”"'’‘·\-—_?？]/g, "").toLowerCase();
  return `${q.subject || ""}|${stem}`;
}
function normalizeAnswer(s, type) {
  let v = tight(s).toUpperCase().replace(/\s/g, "").replace(/[。．，,；;：:、]/g, "");
  if (JUDGE_MAP[v]) return JUDGE_MAP[v];
  if (type === "judge") return JUDGE_MAP[v] || v;
  const letters = (v.match(/[A-F]/g) || []).join("");
  return [...new Set(letters)].sort().join("");
}
const TAG_ONLY_START = /^[（(【\[]\s*(判断|单选|多选|不定项|计算分析|计算|综合|简答|名词解释)(?:题)?\s*(?:[·•\-—]\s*)?((?:19|20)\d{2})?\s*(?:年)?\s*(?:改编|调整)?\s*[）)】\]]\s*(.*)$/;
const ANS_MARK_B = /^[【\[]\s*(答案解析|正确答案|参考答案|答案|解析)\s*[】\]]\s*[:：]?\s*(.*)$/;
const ANS_MARK_P = /^(答案解析|正确答案|参考答案|答案|解析)\s*[:：]\s*(.*)$/;
const SECTION_TYPE = /^[一二三四五六七八九十\d]+\s*[、.．]\s*(单项选择题|多项选择题|不定项选择题|判断题|计算分析题|综合题|简答题)\s*$/;
function parseDocument(text, meta, source = "2026年知了精讲班") {
  const lines = cleanLines(text);
  const answerMarks = [];
  for (let i = 0; i < lines.length; i++) {
    const m = ANS_MARK_B.exec(lines[i]) || ANS_MARK_P.exec(lines[i]);
    if (m && ["正确答案", "参考答案", "答案"].includes(m[1])) answerMarks.push(i);
  }
  const hasAnswerHeading = lines.some((l) => ANS_HEADS.has(l.trim()));
  if (answerMarks.length >= 2 && !hasAnswerHeading) {
    const blocks = [];
    let prev = 0;
    for (const markIdx of answerMarks) {
      const seg = lines.slice(prev, markIdx + 1);
      let qIdx = -1;
      for (let i = seg.length - 2; i >= 0; i--) {
        const l = seg[i];
        if (matchQuestion(l) && !OPT.test(l) || TAG_ONLY_START.test(l)) {
          qIdx = i;
          break;
        }
      }
      if (qIdx >= 0) blocks.push({ qText: seg.slice(qIdx).join("\n"), prefix: seg.slice(0, qIdx).join(" ") });
      prev = markIdx + 1;
    }
    const parsed = blocks.map((b) => parseDocument(b.qText, meta, source));
    const out2 = [], warnings2 = [];
    parsed.forEach((r, i) => {
      var _a;
      if (i > 0 && blocks[i].prefix && ((_a = parsed[i - 1]) == null ? void 0 : _a.questions[0])) {
        const clean = blocks[i].prefix.replace(/[【\[](?:答案解析|解析|提示|拓展)[】\]]\s*[:：]?/g, "").trim();
        parsed[i - 1].questions[0].explain = (parsed[i - 1].questions[0].explain + " " + clean).trim();
      }
      out2.push(...r.questions);
      warnings2.push(...r.warnings);
    });
    return { questions: out2, warnings: warnings2 };
  }
  const rawQ = [], answers = {};
  let cur = null, curNo = null, inAnswer = false, autoNo = 0, lastMark = null, markTarget = null, sectionType = "", seq = 0;
  const usedNos = /* @__PURE__ */ new Set();
  const uidByNo = /* @__PURE__ */ new Map();
  const ensure = (n) => answers[n] || (answers[n] = { answer: "", explain: "" });
  const nextAutoNo = () => {
    do {
      autoNo++;
    } while (usedNos.has(autoNo));
    usedNos.add(autoNo);
    return autoNo;
  };
  function startQuestion(no, text2, tm) {
    if (cur) rawQ.push(cur);
    const finalNo = no || nextAutoNo();
    usedNos.add(finalNo);
    const uid = ++seq;
    uidByNo.set(finalNo, uid);
    lastMark = null;
    markTarget = null;
    cur = {
      uid,
      no: finalNo,
      text: (text2 || "").trim(),
      opts: [],
      tagType: tm ? TYPE_MAP[tm[1]][0] : sectionType,
      tagYear: tm ? tm[2] || "" : ""
    };
    const seg = splitOptionSegments(cur.text);
    if (seg && (seg.options.length >= 2 || !seg.prefix)) {
      cur.text = seg.prefix;
      cur.opts.push(...seg.options);
    }
  }
  function attachMark(kind, body) {
    const n = curNo != null ? curNo : cur ? cur.uid : null;
    if (n == null || !body) return false;
    const a = ensure(n);
    if (kind === "解析") a.explain = (a.explain + " " + body).trim();
    else a.answer = body;
    lastMark = kind;
    markTarget = n;
    return true;
  }
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!inAnswer && ANS_HEADS.has(line.trim())) {
      inAnswer = true;
      curNo = null;
      continue;
    }
    const sec = SECTION_TYPE.exec(line.trim());
    if (sec && !inAnswer) {
      sectionType = sectionTypeOf(sec[1]);
      uidByNo.clear();
      continue;
    }
    const am = ANS_MARK_B.exec(line) || ANS_MARK_P.exec(line);
    if (am && !matchAnswer(line)) {
      const label = am[1];
      const kind = /解析/.test(label) ? "解析" : "答案";
      if (attachMark(kind, am[2].trim())) continue;
    }
    if (!inAnswer) {
      const qm = matchQuestion(line);
      const tm = TAG_ONLY_START.exec(line);
      const isNew = qm && !OPT.test(line) || !!tm;
      if (isNew && lastMark && markTarget != null) {
        const window2 = lines.slice(li, li + 30).join("\n");
        const hasAnswerMark = /[【\[]\s*(正确答案|参考答案|答案)\s*[】\]]/.test(window2);
        if (!hasAnswerMark) {
          ensure(markTarget).explain += " " + line;
          continue;
        }
      }
      if (qm && !OPT.test(line)) {
        startQuestion(qm.no, qm.text);
        continue;
      }
      if (tm) {
        startQuestion(null, tm[3], tm);
        continue;
      }
      if (lastMark && markTarget != null) {
        ensure(markTarget).explain += " " + line;
        continue;
      }
      if (!cur) continue;
      const seg = splitOptionSegments(line);
      const om = OPT.exec(line);
      if (seg && (seg.options.length >= 2 || !seg.prefix)) {
        if (seg.prefix) cur.text += " " + seg.prefix;
        cur.opts.push(...seg.options);
      } else if (om) cur.opts.push([(om[1] || om[2] || om[3]).toUpperCase(), om[4].trim()]);
      else if (cur.opts.length) cur.opts[cur.opts.length - 1][1] += " " + line;
      else cur.text += " " + line;
    } else {
      const m = matchAnswer(line);
      if (m) {
        curNo = uidByNo.get(m.no) ?? m.no;
        ensure(curNo).answer = m.rest;
        if (m.extra) ensure(curNo).explain = (ensure(curNo).explain + " " + m.extra).trim();
        continue;
      }
      const tm = ANS_TABLE.exec(line);
      if (tm) {
        const a = +tm[1], b = +tm[2];
        const toks = tm[3].toUpperCase().match(/[√✓✔×✗✘A-FＡ-Ｆ]+/g) || [];
        if (toks.length === b - a + 1) {
          for (let i = 0; i < toks.length; i++) ensure(uidByNo.get(a + i) ?? a + i).answer = toks[i];
          continue;
        }
      }
      if (curNo == null) continue;
      if (/^[【\[]解析[】\]]/.test(line)) {
        ensure(curNo).explain += " " + line.replace(/^[【\[]解析[】\]]\s*[:：]?\s*/, "");
        continue;
      }
      const ans = ensure(curNo).answer;
      if (/^[√×A-F]{1,6}$/.test(tight(ans))) ensure(curNo).explain += " " + line;
      else ensure(curNo).answer = (ans + " " + line).trim();
    }
  }
  if (cur) rawQ.push(cur);
  const out = [], warnings = [];
  for (const item of rawQ) {
    let text2 = item.text;
    let type = item.tagType || "", typeLabel = type ? TYPE_LABEL_BY_CODE[type] || "" : "", year = item.tagYear || "";
    const bm = TAGBR.exec(text2);
    if (bm) {
      const tm = TAG.exec(bm[1].trim());
      if (tm) {
        [type, typeLabel] = TYPE_MAP[tm[1]];
        year = tm[2] || "";
        text2 = bm[2].trim();
      }
    }
    if (!type) {
      const tm2 = /[（(【\[]\s*(判断|单选|多选|不定项|计算分析|计算|综合|简答)(?:题)?\s*[·•\-—]\s*((?:19|20)\d{2})?\s*[）)】\]]/.exec(text2);
      if (tm2) {
        [type, typeLabel] = TYPE_MAP[tm2[1]];
        year = tm2[2] || "";
        text2 = (text2.slice(0, tm2.index) + text2.slice(tm2.index + tm2[0].length)).trim();
      }
    }
    let stem = text2;
    const av = answers[item.uid] || { answer: "", explain: "" };
    const INLINE_PATTERNS = [
      /(?:参考答案|正确答案|答案)\s*(?:为|是)?\s*[:：]?\s*([√✓✔×✗✘A-F]{1,6})/,
      /^选\s*([A-F]{1,6})(?:\s|$)/
    ];
    for (const re of INLINE_PATTERNS) {
      const im = re.exec(stem);
      if (im) {
        if (!av.answer) av.answer = im[1];
        stem = stem.replace(im[0], "").trim();
        break;
      }
    }
    const opts = item.opts.map(([k, v]) => ({ key: k, text: tight(v) }));
    const answerHint = normalizeAnswer(tight(av.answer), "");
    let rawAns = tight(av.answer);
    let ans = rawAns ? normalizeAnswer(rawAns, type) : "";
    if (!type) {
      if (answerHint === "√" || answerHint === "×") {
        type = "judge";
        typeLabel = "判断题";
      } else if (/^[A-F]+$/.test(answerHint)) {
        type = answerHint.length > 1 ? "multi" : "single";
        typeLabel = answerHint.length > 1 ? "多选题" : "单选题";
      } else if (opts.length >= 2) {
        type = "single";
        typeLabel = "单选题";
      } else if (rawAns.length > 8) {
        type = "calculation";
        typeLabel = "计算分析题";
      } else {
        type = "judge";
        typeLabel = "判断题";
      }
      warnings.push(`第${item.no}题未识别题型，已根据答案与选项推断为${typeLabel}`);
    }
    let answerKind = ["calculation", "comprehensive", "short"].includes(type) ? "text" : "choice";
    if (answerKind === "choice" && !/^[√×A-F]{1,6}$/.test(ans)) answerKind = "text";
    if (answerKind === "text") ans = rawAns;
    if (!ans) {
      warnings.push(`第${item.no}题缺答案，已跳过`);
      continue;
    }
    if (answerKind === "choice") {
      if (type === "judge" && !["√", "×"].includes(ans)) {
        warnings.push(`第${item.no}题判断题答案异常：${ans}`);
        continue;
      }
      if (["single", "multi", "indefinite"].includes(type)) {
        const keys = new Set(opts.map((o) => o.key));
        if (![...ans].every((c) => keys.has(c))) {
          warnings.push(`第${item.no}题答案${ans}不在选项中`);
          continue;
        }
      }
      if (type === "single" && ans.length > 1) {
        type = "multi";
        typeLabel = "多选题";
      }
    }
    stem = tight(stem).replace(/[。\s]+$/, "");
    if (!/[。？?）)]$/.test(stem)) stem += "。";
    const chapter = meta.chapter || detectChapter(meta.fileName || "");
    const subj = meta.subject || detectSubject(meta.parentName || meta.fileName || "");
    out.push({
      id: `${subj.code}-${String(chapter.no).padStart(2, "0")}-${String(item.uid).padStart(3, "0")}-${hashId(source + stem)}`,
      subject: subj.subject,
      subjectCode: subj.code,
      chapterNo: chapter.no,
      chapterTitle: chapter.title,
      type,
      typeLabel,
      year,
      tagNote: "",
      source,
      sourceFile: meta.fileName || "",
      no: item.no,
      stem,
      options: opts,
      answer: ans,
      answerKind,
      explain: tight(av.explain || "")
    });
  }
  return { questions: out, warnings };
}
function hashId(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 6);
}
const TYPE_LABEL_BY_CODE = Object.fromEntries(Object.values(TYPE_MAP).map(([code, label]) => [code, label]));
function sectionTypeOf(label) {
  if (label === "单项选择题") return "single";
  if (label === "多项选择题") return "multi";
  if (label === "不定项选择题") return "indefinite";
  if (label === "判断题") return "judge";
  if (label === "计算分析题") return "calculation";
  if (label === "综合题") return "comprehensive";
  if (label === "简答题") return "short";
  return "";
}
function makeQuestion(f) {
  const subj = f.subjectObj || detectSubject(f.subject || "");
  const chapterNo = Math.max(0, +f.chapterNo || 0);
  const chapterTitle = tight(f.chapterTitle || (chapterNo ? `第${chapterNo}章` : "未分章节"));
  const type = f.type || "single";
  const options = (f.options || []).map((o, i) => ({ key: tight(o.key || "ABCDEF"[i] || "A").toUpperCase().slice(0, 1), text: tight(o.text || "") })).filter((o) => o.text);
  let answer = tight(f.answer || "");
  let answerKind = ["calculation", "comprehensive", "short"].includes(type) ? "text" : "choice";
  if (answerKind === "choice") {
    answer = normalizeAnswer(answer, type);
    if (!/^[√×A-F]{1,6}$/.test(answer)) answerKind = "text";
  }
  let stem = tight(f.stem || "");
  if (!/[。？?）)]$/.test(stem)) stem += "。";
  return {
    id: `M-${Date.now().toString(36)}-${hashId(stem)}`,
    subject: subj.subject,
    subjectCode: subj.code,
    chapterNo,
    chapterTitle,
    type,
    typeLabel: f.typeLabel || TYPE_LABEL_BY_CODE[type] || "单选题",
    year: tight(f.year || ""),
    tagNote: "",
    source: tight(f.source || "手动录入"),
    sourceFile: f.sourceFile || "手动录入",
    no: +f.no || 1,
    stem,
    options,
    answer,
    answerKind,
    explain: tight(f.explain || ""),
    tags: f.tags || [],
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function extractText(input) {
  const name = (input.name || "").toLowerCase();
  if (name.endsWith(".pdf")) {
    const data = new Uint8Array(await input.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const lines = [];
      let y = null, buf = "";
      const flush = () => {
        if (buf.trim()) lines.push(buf.trim());
        buf = "";
      };
      for (const it of tc.items) {
        const str = it.str || "";
        if (!str.trim()) continue;
        const cy = it.transform ? it.transform[5] : 0;
        if (y != null && Math.abs(cy - y) > 3) {
          flush();
          y = cy;
        } else y = cy;
        buf += str;
      }
      flush();
      pages.push(lines.join("\n"));
    }
    return pages.join("\n");
  }
  if (name.endsWith(".docx")) {
    const buf = await input.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    return res.value;
  }
  if (input.text) return await input.text();
  return new TextDecoder().decode(await input.arrayBuffer());
}
async function importFiles(paths, opts) {
  const api = window.electronAPI;
  const results = [], errors = [];
  for (const filePath of paths) {
    const fileName = filePath.split(/[\\/]/).pop();
    const parentName = filePath.split(/[\\/]/).slice(-2, -1)[0] || "";
    try {
      let input;
      if (api == null ? void 0 : api.readFileB64) {
        const res = await api.readFileB64(filePath);
        if (!res.ok) throw new Error(res.error || "读取失败");
        const bin = atob(res.data);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        input = {
          name: fileName,
          arrayBuffer: async () => bytes.buffer,
          text: async () => new TextDecoder("utf-8").decode(bytes)
        };
      } else {
        input = { name: fileName, ...{ path: filePath } };
        errors.push(`${fileName}：浏览器模式不支持本地路径读取`);
        continue;
      }
      const text = await extractText(input);
      const meta = {
        fileName,
        parentName,
        subject: opts.subject && opts.subject !== "auto" ? detectSubject(opts.subject) : detectSubject(parentName + fileName),
        chapter: detectChapter(fileName)
      };
      const parsed = parseDocument(text, meta, opts.source);
      results.push(...parsed.questions);
      errors.push(...parsed.warnings.slice(0, 5).map((w) => `${fileName}：${w}`));
      if (!parsed.questions.length) errors.push(`${fileName}：未识别到有效题目，请检查文件排版`);
    } catch (e) {
      errors.push(`${fileName}：${e.message || e}`);
    }
  }
  return { questions: results, errors };
}
export {
  cleanLines,
  detectChapter,
  detectSubject,
  extractText,
  importFiles,
  makeQuestion,
  parseDocument,
  questionKey,
  tight
};
