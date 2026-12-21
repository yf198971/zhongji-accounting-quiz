# -*- coding: utf-8 -*-
"""全库自动打标：按受控词表别名匹配题干+选项+解析，章节内优先。
保留试点已人工校对的前3章标签（kpSource=pilot-v1）。
"""
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QPATH = ROOT / 'data' / 'questions.json'
MPATH = ROOT / 'data' / 'knowledge-map.json'
KMAP = json.loads(MPATH.read_text(encoding='utf-8'))['subjects']

def score_point(point, stem, opts, explain):
    score = 0
    for alias in point['aliases']:
        a = alias.strip()
        if not a:
            continue
        if a in stem: score += 3
        if a in opts: score += 1
        if a in explain: score += 1
    return score

def auto_tag(q):
    subject = q['subject']
    chapters = KMAP.get(subject, {})
    if not chapters: return [], 'no-map'
    points = []
    for no, ch in chapters.items():
        if str(q.get('chapterNo')) == str(no) or q.get('chapterTitle') and q['chapterTitle'] == ch['title']:
            points.extend(ch['points'])
    stem, opts, explain = q.get('stem',''), ' '.join(o.get('text','') for o in q.get('options',[])), q.get('explain','')
    scored = [(score_point(p, stem, opts, explain), p['id']) for p in points]
    scored = [(s, i) for s, i in scored if s > 0]
    how = 'auto'
    if not scored:
        all_points = [p for no, ch in chapters.items() if no != '0' for p in ch['points'] if p['id'][-2:] != '99']
        scored = [(score_point(p, stem, opts, explain), p['id']) for p in all_points]
        scored = [(s, i) for s, i in scored if s > 0]
        how = 'auto-cross'
    if not scored:
        ch = chapters.get(str(q.get('chapterNo')), chapters.get('0'))
        return [ch['points'][-1]['id']], 'fallback'
    scored.sort(key=lambda x: (-x[0], x[1]))
    top = scored[0][0]
    picked = [i for s, i in scored if s >= max(1, top * 0.6)][:2]
    return picked, how

def main():
    questions = json.loads(QPATH.read_text(encoding='utf-8'))
    stats = Counter()
    for q in questions:
        if q.get('kpSource') == 'pilot-v1':
            stats['kept'] += 1
            continue
        ids, how = auto_tag(q)
        q['knowledgePoints'] = ids
        q['kpSource'] = how
        stats[how] += 1
    QPATH.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding='utf-8')

    tagged = [q for q in questions if q.get('knowledgePoints')]
    print('处理统计:', dict(stats))
    print(f'全库 {len(questions)} 题，带标签 {len(tagged)} 题，未打标 {len(questions)-len(tagged)} 题')
    miss = [q for q in questions if not q.get('knowledgePoints')]
    by_ch = Counter((q['subject'], q['chapterNo']) for q in miss)
    print('未打标较多的章节:', by_ch.most_common(15))
    dist = Counter(pid for q in tagged for pid in q['knowledgePoints'])
    print(f'使用中的知识点: {len(dist)} / 179')
    print('标签数最多的点:', dist.most_common(8))
    print('零使用的点:', [p['id'] for sub in KMAP.values() for c in sub.values() for p in c['points'] if p['id'] not in dist][:30])

if __name__ == '__main__':
    main()
