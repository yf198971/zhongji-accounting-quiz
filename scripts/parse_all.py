# -*- coding: utf-8 -*-
"""把「之了课堂 习题纯享」系列 PDF 题库解析为结构化 questions.json。

用法: python scripts/parse_all.py [--root 题库目录] [--out 输出json] [--report 报告]
"""
import os, re, json, sys, hashlib, argparse
from collections import Counter, defaultdict

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

import pdfplumber

DEFAULT_ROOT = r"E:\Users\yyy\Desktop\ai-passport\TRAE\题库"
DEFAULT_OUT = r"E:\Users\yyy\Desktop\ai-passport\WB\data\questions.json"
SOURCE = "2026年知了精讲班"

SUBJECTS = {
    "会计事务": ("中级会计实务", "ACCT"),
    "经济法": ("经济法", "ECON"),
    "财务管理": ("财务管理", "FIN"),
}
TYPE_MAP = {
    "判断": ("judge", "判断题"),
    "单选": ("single", "单选题"),
    "多选": ("multi", "多选题"),
    "不定项": ("indefinite", "不定项选择题"),
    "计算分析": ("calculation", "计算分析题"),
    "计算": ("calculation", "计算分析题"),
    "综合": ("comprehensive", "综合题"),
    "简答": ("short", "简答题"),
}
CN_NUM = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}

NOISE = [
    re.compile(r"^\d{1,3}$"),
    re.compile(r"^学会计就到之了课堂$"),
    re.compile(r"^\d*\s*学会计就到之了课堂$"),
    re.compile(r"^网址\s*[:：]"),
    re.compile(r"^https?://\S*$"),
    re.compile(r"^www\.\S+\.\S+$"),
    re.compile(r"^第[一二三四五六七八九十\d]+章.{0,60}习题纯享"),
    re.compile(r"^第[一二三四五六七八九十\d]+章\s*习题纯享"),
    re.compile(r"^第[一二三四五六七八九十\d]+章\s*$"),
]
QSTART = re.compile(r"^(\d{1,3})\s*[.．、]\s*(?!\d)(.*)$")
OPT = re.compile(r"^(?:[（(]\s*)?([A-Fａ-ｆＡ-Ｆ])\s*(?:[）)]|[.．、])\s*(.*)$")
ANS_ENTRY = re.compile(r"^(\d{1,3})\s*[.．、]?\s*[【\[]?\s*答案\s*[】\]]?\s*[:：]?\s*(.*)$")
ANS_TABLE = re.compile(r"^(\d{1,3})\s*[-~－—]\s*(\d{1,3})\s+(.+)$")
TAG_RE = re.compile(r"^(判断|单选|多选|不定项|计算分析|计算|综合|简答|名词解释)(?:题)?\s*[·•\-—:：]?\s*((?:19|20)\d{2})?\s*(年)?\s*(改编|调整)?$")
INLINE_ANS = re.compile(r"(?:参考答案|正确答案|答案)\s*[:：]\s*([√✓✔×✗✘A-FＡ-Ｆ]{1,6})")
ANS_HEADS = ("参考答案", "答案与解析", "参考答案及解析", "答案详解")


def norm(s):
    s = s.replace("\xa0", " ").replace("\u3000", " ")
    return re.sub(r"\s+", " ", s).strip()


def tight(s):
    """清除 PDF 抽取造成的字间空格，保留英文单词间空格"""
    s = re.sub(r"\s+", " ", s or "").strip()
    for _ in range(3):
        s = re.sub(r"(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])", "", s)
    s = re.sub(r"\s+([，。；：、！？）】%％])", r"\1", s)
    s = re.sub(r"([（【])\s+", r"\1", s)
    s = re.sub(r"(?<=[A-Za-z0-9])\s+(?=[\u4e00-\u9fff])", "", s)
    s = re.sub(r"(?<=[\u4e00-\u9fff])\s+(?=[A-Za-z0-9])", "", s)
    s = re.sub(r"(?<=\d)\s+(?=[%％])", "", s)
    return s.strip()


def is_noise(line):
    return any(r.match(line) for r in NOISE)


def read_lines(path):
    lines = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for raw in (page.extract_text() or "").split("\n"):
                line = norm(raw)
                if line and not is_noise(line):
                    lines.append(line)
    return lines


def chapter_info(filename):
    m = re.search(r"第\s*([0-9]+|[一二三四五六七八九十]+)\s*章", filename)
    if not m:
        return 0, ""
    raw = m.group(1)
    no = int(raw) if raw.isdigit() else CN_NUM.get(raw, 0)
    rest = filename[m.end():]
    rest = re.sub(r"^[（(]?习题纯享[）)]?", "", rest).strip()
    rest = re.sub(r"^[—\-–|]\s*", "", rest)
    title = re.sub(r"[（(]习题纯享[）)]?\.pdf$", "", rest, flags=re.I)
    title = re.sub(r"习题纯享\.pdf$", "", title, flags=re.I)
    title = re.sub(r"\.pdf$", "", title, flags=re.I).strip().strip("-—–|").strip()
    if title.endswith("）") and title.count("（") < title.count("）"):
        title = title[:-1]
    if not title:
        title = "第%s章" % raw
    return no, title


def normalize_answer(s, qtype):
    s = s.strip().upper().replace(" ", "")
    trans = {"✓": "√", "✔": "√", "√": "√", "对": "√", "T": "√", "TRUE": "√",
             "✗": "×", "✘": "×", "╳": "×", "错": "×", "F": "×", "FALSE": "×"}
    if s in trans:
        return trans[s]
    if qtype == "judge":
        return trans.get(s, s)
    letters = "".join(re.findall(r"[A-F]", s))
    return "".join(sorted(set(letters)))


def parse_questions(lines, meta):
    """返回 (题目列表, 告警列表)"""
    q_lines, a_lines = [], []
    seen_answer = False
    for line in lines:
        if not seen_answer and line.strip() in ANS_HEADS:
            seen_answer = True
            continue
        (a_lines if seen_answer else q_lines).append(line)

    raw_q, warns = [], []
    cur = None
    qstart_ex = re.compile(r"^【\s*例\s*(\d{1,3})\s*】\s*(.*)$")
    for line in q_lines:
        m = QSTART.match(line)
        ex = qstart_ex.match(line) if not m else None
        if (m or ex) and not OPT.match(line):
            mm = m or ex
            no = int(mm.group(1))
            if cur:
                raw_q.append(cur)
            cur = {"no": no, "text": mm.group(2).strip()}
            continue
        if cur is None:
            continue
        om = OPT.match(line)
        if om:
            key = om.group(1).upper()
            cur.setdefault("opts", []).append([key, om.group(2).strip()])
        else:
            if cur.get("opts"):
                cur["opts"][-1][1] += " " + line
            else:
                cur["text"] += " " + line
    if cur:
        raw_q.append(cur)

    # 答案
    answers = defaultdict(dict)
    cur_no = None
    for line in a_lines:
        m = ANS_ENTRY.match(line)
        if m:
            cur_no = int(m.group(1))
            answers[cur_no]["answer"] = m.group(2).strip()
            continue
        m = ANS_TABLE.match(line)
        if m:
            a, b, rest = int(m.group(1)), int(m.group(2)), m.group(3)
            toks = re.findall(r"[√✓✔×✗✘A-FＡ-Ｆ]+", rest.upper())
            if len(toks) == b - a + 1:
                for i, t in enumerate(toks):
                    answers[a + i]["answer"] = t
                continue
        if cur_no is None:
            continue
        if line.startswith("【解析】") or line.startswith("[解析]"):
            body = re.sub(r"^[【\[]解析[】\]]\s*[:：]?\s*", "", line)
            answers[cur_no]["explain"] = (answers[cur_no].get("explain", "") + " " + body).strip()
            continue
        # 短答案（√×/字母）后的续行归解析；长文本答案（计算分析题）续行仍归答案
        cur_ans = answers[cur_no].get("answer", "")
        if re.fullmatch(r"[√×A-F]{1,6}", cur_ans):
            answers[cur_no]["explain"] = (answers[cur_no].get("explain", "") + " " + line).strip()
        else:
            answers[cur_no]["answer"] = (cur_ans + " " + line).strip()

    out = []
    for item in raw_q:
        tag_text = item["text"]
        qtype, qtype_label, year, tag_note = "", "", "", ""
        mtag = re.match(r"^[（(【\[]\s*([^）)】\]]{1,18})\s*[）)】\]]\s*(.*)$", tag_text)
        if mtag:
            tag = mtag.group(1).strip()
            tm = TAG_RE.match(tag)
            if tm:
                qtype, qtype_label = TYPE_MAP[tm.group(1)]
                year = tm.group(2) or ""
                tag_note = tm.group(4) or ""
                tag_text = mtag.group(2).strip()
        # 兜底：内联标记写在题干前
        if not qtype:
            tm2 = re.search(r"[（(【\[]\s*(判断|单选|多选|不定项|计算|综合|简答)(?:题)?\s*[·•\-—]\s*((?:19|20)\d{2})?\s*[）)】\]]", tag_text)
            if tm2:
                qtype, qtype_label = TYPE_MAP[tm2.group(1)]
                year = tm2.group(2) or ""
                tag_text = (tag_text[:tm2.start()] + tag_text[tm2.end():]).strip()

        stem = tag_text
        ans_raw = answers.get(item["no"], {})
        inline = INLINE_ANS.search(stem)
        if inline:
            ans_raw.setdefault("answer", inline.group(1))
            stem = INLINE_ANS.sub("", stem).strip()

        opts = [{"key": k, "text": tight(" ".join(v).strip())} for k, v in item.get("opts", [])]
        raw_ans = tight(ans_raw.get("answer", ""))
        ans = normalize_answer(raw_ans, qtype) if raw_ans else ""
        answer_kind = "text" if qtype in ("calculation", "comprehensive", "short") else "choice"
        if answer_kind == "choice" and not re.fullmatch(r"[√×A-F]{1,6}", ans):
            answer_kind = "text"
        explain = tight(ans_raw.get("explain", ""))

        # 校验与推断
        if not qtype:
            if len(opts) >= 2:
                qtype, qtype_label = "single", "单选题"
            else:
                qtype, qtype_label = "judge", "判断题"
            warns.append("%s 第%d题未识别题型标记，推断为%s" % (meta["source_file"], item["no"], qtype_label))
        if answer_kind == "text":
            ans = raw_ans
            if not ans:
                warns.append("%s 第%d题缺答案" % (meta["source_file"], item["no"]))
                continue
        else:
            if not ans:
                warns.append("%s 第%d题缺答案" % (meta["source_file"], item["no"]))
                continue
            if qtype in ("single", "multi", "indefinite") and ans not in ("√", "×"):
                keys = {o["key"] for o in opts}
                if not set(ans).issubset(keys):
                    warns.append("%s 第%d题答案%s不在选项%s中" % (meta["source_file"], item["no"], ans, sorted(keys)))
                    continue
            if qtype == "single" and ans not in ("√", "×") and len(ans) > 1:
                warns.append("%s 第%d题单选却有多个答案%s，按多选处理" % (meta["source_file"], item["no"], ans))
                qtype, qtype_label = "multi", "多选题"
            if qtype == "judge" and ans not in ("√", "×"):
                warns.append("%s 第%d题判断题答案异常: %s" % (meta["source_file"], item["no"], ans))
                continue

        stem = tight(stem).strip(" 。") + ("。" if not stem.rstrip().endswith(("。", "？", "?", "）", ")")) else "")
        uid = "%s-%02d-%03d" % (meta["subject_code"], meta["chapter_no"], item["no"])
        out.append({
            "id": uid,
            "subject": meta["subject"],
            "subjectCode": meta["subject_code"],
            "chapterNo": meta["chapter_no"],
            "chapterTitle": meta["chapter_title"],
            "type": qtype,
            "typeLabel": qtype_label,
            "year": year,
            "tagNote": tag_note,
            "source": SOURCE,
            "sourceFile": meta["source_file"],
            "no": item["no"],
            "stem": stem,
            "options": opts,
            "answer": ans,
            "answerKind": answer_kind,
            "explain": explain,
        })
    return out, warns


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=DEFAULT_ROOT)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--report", default=r"E:\Users\yyy\Desktop\ai-passport\WB\data\parse_report.txt")
    a = ap.parse_args()

    all_q, all_warn, per_file = [], [], []
    pdfs = sorted(
        [os.path.join(dp, f) for dp, _, fs in os.walk(a.root) for f in fs if f.lower().endswith(".pdf")],
        key=lambda p: (os.path.basename(os.path.dirname(p)), os.path.basename(p)),
    )
    for path in pdfs:
        folder = os.path.basename(os.path.dirname(path))
        if folder not in SUBJECTS:
            all_warn.append("未知科目目录: %s" % folder)
            continue
        subject, code = SUBJECTS[folder]
        ch_no, ch_title = chapter_info(os.path.basename(path))
        meta = {"subject": subject, "subject_code": code, "chapter_no": ch_no,
                "chapter_title": ch_title, "source_file": os.path.basename(path)}
        try:
            lines = read_lines(path)
            qs, warns = parse_questions(lines, meta)
        except Exception as e:
            all_warn.append("解析失败 %s: %s" % (os.path.basename(path), e))
            continue
        all_q.extend(qs)
        all_warn.extend(warns)
        per_file.append((meta, len(qs), len(warns)))

    # 去重（同科目+章节+题干哈希）
    seen, dedup = set(), []
    dup = 0
    for q in all_q:
        key = hashlib.md5((q["subject"] + q["chapterTitle"] + q["stem"]).encode("utf-8")).hexdigest()
        if key in seen:
            dup += 1
            continue
        seen.add(key)
        dedup.append(q)

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(dedup, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    rep = ["# 题库解析报告", "源文件数: %d" % len(pdfs), "解析题目: %d" % len(all_q),
           "去重后入库: %d (重复 %d)" % (len(dedup), dup), "", "## 分文件明细"]
    for meta, n, w in per_file:
        rep.append("  %s | %s 第%d章 %s | %d题 | %d告警" %
                   (meta["subject"], meta["subject"], meta["chapter_no"], meta["chapter_title"], n, w))
    rep += ["", "## 总体统计"]
    for k, n in Counter(q["subject"] for q in dedup).items():
        rep.append("  %s: %d题" % (k, n))
    for k, n in Counter(q["typeLabel"] for q in dedup).items():
        rep.append("  %s: %d题" % (k, n))
    rep.append("  缺解析: %d题" % sum(1 for q in dedup if not q["explain"]))
    rep.append("  有年份标记: %d题" % sum(1 for q in dedup if q["year"]))
    rep += ["", "## 告警 (%d)" % len(all_warn)]
    rep += ["  " + w for w in all_warn[:200]]
    open(a.report, "w", encoding="utf-8").write("\n".join(rep))
    print("\n".join(rep[:20]))
    print("\n... 完整报告: %s" % a.report)


if __name__ == "__main__":
    main()
