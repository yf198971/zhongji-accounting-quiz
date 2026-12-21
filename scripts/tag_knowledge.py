# -*- coding: utf-8 -*-
"""为试点章节写入知识点标签（受控词表 ID）。
用法：python scripts/tag_knowledge.py
幂等：重复执行只会覆盖试点章节的 knowledgePoints 字段。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QPATH = ROOT / 'data' / 'questions.json'
MPATH = ROOT / 'data' / 'knowledge-map.json'

# 人工校对后的标签映射：(章, 题号) -> 知识点 ID 列表
TAGS = {
    # 第1章 总论
    (1, 1): ['ACCT-01-01'], (1, 2): ['ACCT-01-01'], (1, 3): ['ACCT-01-02'],
    (1, 4): ['ACCT-01-03'], (1, 5): ['ACCT-01-03'], (1, 6): ['ACCT-01-04'],
    (1, 7): ['ACCT-01-04'], (1, 8): ['ACCT-01-05'], (1, 9): ['ACCT-01-05'],
    (1, 10): ['ACCT-01-06'], (1, 11): ['ACCT-01-01'], (1, 12): ['ACCT-01-01'],
    (1, 13): ['ACCT-01-05'], (1, 14): ['ACCT-01-05'], (1, 15): ['ACCT-01-03'],
    (1, 16): ['ACCT-01-04'], (1, 17): ['ACCT-01-03'], (1, 18): ['ACCT-01-03'],
    (1, 19): ['ACCT-01-03'], (1, 20): ['ACCT-01-03'], (1, 21): ['ACCT-01-03'],
    (1, 22): ['ACCT-01-05'], (1, 23): ['ACCT-01-05'],
    # 第2章 存货
    (2, 1): ['ACCT-02-01'], (2, 2): ['ACCT-02-02'], (2, 3): ['ACCT-02-02'],
    (2, 4): ['ACCT-02-02'], (2, 5): ['ACCT-02-02'], (2, 6): ['ACCT-02-03'],
    (2, 7): ['ACCT-02-03'], (2, 8): ['ACCT-02-04'], (2, 9): ['ACCT-02-05'],
    (2, 10): ['ACCT-02-05', 'ACCT-02-06'], (2, 11): ['ACCT-02-05'], (2, 12): ['ACCT-02-05'],
    (2, 13): ['ACCT-02-06'], (2, 14): ['ACCT-02-02', 'ACCT-02-06'], (2, 15): ['ACCT-02-06'],
    (2, 16): ['ACCT-02-06'], (2, 17): ['ACCT-02-05', 'ACCT-02-06'], (2, 18): ['ACCT-02-02'],
    (2, 19): ['ACCT-02-02'], (2, 20): ['ACCT-02-02'], (2, 21): ['ACCT-02-02'],
    (2, 22): ['ACCT-02-03'], (2, 23): ['ACCT-02-05'], (2, 24): ['ACCT-02-05'],
    (2, 25): ['ACCT-02-05'], (2, 26): ['ACCT-02-05'], (2, 27): ['ACCT-02-01', 'ACCT-02-04'],
    (2, 28): ['ACCT-02-05'], (2, 29): ['ACCT-02-02'], (2, 30): ['ACCT-02-06'],
    (2, 31): ['ACCT-02-02'], (2, 32): ['ACCT-02-03'], (2, 33): ['ACCT-02-06'],
    (2, 34): ['ACCT-02-02'], (2, 35): ['ACCT-02-02'], (2, 36): ['ACCT-02-05'],
    (2, 37): ['ACCT-02-03'], (2, 38): ['ACCT-02-06'],
    # 第3章 固定资产
    (3, 1): ['ACCT-03-01'], (3, 2): ['ACCT-03-01'], (3, 3): ['ACCT-03-02'],
    (3, 4): ['ACCT-03-02'], (3, 5): ['ACCT-03-02'], (3, 6): ['ACCT-03-03'],
    (3, 7): ['ACCT-03-03'], (3, 8): ['ACCT-03-03'], (3, 9): ['ACCT-03-03'],
    (3, 10): ['ACCT-03-04'], (3, 11): ['ACCT-03-05'], (3, 12): ['ACCT-03-05'],
    (3, 13): ['ACCT-03-05', 'ACCT-03-06'], (3, 14): ['ACCT-03-05'], (3, 15): ['ACCT-03-02', 'ACCT-03-03'],
    (3, 16): ['ACCT-03-06'], (3, 17): ['ACCT-03-06'], (3, 18): ['ACCT-03-07'],
    (3, 19): ['ACCT-03-05', 'ACCT-03-07'], (3, 20): ['ACCT-03-02'], (3, 21): ['ACCT-03-03'],
    (3, 22): ['ACCT-03-03'], (3, 23): ['ACCT-03-07'], (3, 24): ['ACCT-03-06'],
    (3, 25): ['ACCT-03-01'], (3, 26): ['ACCT-03-02'], (3, 27): ['ACCT-03-07'],
    (3, 28): ['ACCT-03-06'], (3, 29): ['ACCT-03-03'], (3, 30): ['ACCT-03-02'],
    (3, 31): ['ACCT-03-07'], (3, 32): ['ACCT-03-08'], (3, 33): ['ACCT-03-05', 'ACCT-03-07'],
    (3, 34): ['ACCT-03-01', 'ACCT-03-02'], (3, 35): ['ACCT-03-08'], (3, 36): ['ACCT-03-04'],
    (3, 37): ['ACCT-03-05'], (3, 38): ['ACCT-03-06'], (3, 39): ['ACCT-03-06', 'ACCT-03-07'],
    (3, 40): ['ACCT-03-07'],
}

def main():
    questions = json.loads(QPATH.read_text(encoding='utf-8'))
    kmap = json.loads(MPATH.read_text(encoding='utf-8'))
    valid = set()
    for points in kmap['subjects']['中级会计实务'].values():
        for p in points['points']:
            valid.add(p['id'])

    for k, ids in TAGS.items():
        for pid in ids:
            assert pid in valid, f'未知知识点 {pid}'

    touched, missing = 0, []
    for q in questions:
        if q['subject'] == '中级会计实务' and q['chapterNo'] in (1, 2, 3):
            key = (q['chapterNo'], q['no'])
            if key in TAGS:
                q['knowledgePoints'] = TAGS[key]
                q['kpSource'] = 'pilot-v1'
                touched += 1
            else:
                missing.append(key)
    QPATH.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding='utf-8')

    from collections import Counter
    tagged = [q for q in questions if q.get('knowledgePoints')]
    print(f'已打标: {touched} 题；未覆盖: {missing}')
    print(f'全库带标签: {len(tagged)} 题')
    print('知识点分布:')
    c = Counter(pid for q in tagged for pid in q['knowledgePoints'])
    for pid, n in sorted(c.items()):
        print(f'  {pid}: {n}')

if __name__ == '__main__':
    main()
