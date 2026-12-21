# 中级会计刷题助手

一个**完全本地离线**的桌面刷题应用，面向中级会计职称考试（中级会计实务 / 经济法 / 财务管理三科）。基于 Electron + React + Vite，数据存本机 IndexedDB，不联网、不上传。

## 题库数据（不随仓库提供）

本仓库**不含题库数据**（`questions.json`、`knowledge-map.json` 等已从版本库移除，见 `.gitignore`）。源码直接 import 了这些文件，因此 clone 后需先自备题库才能编译运行：

- `app/src/data/questions.json`：题目数组，格式参考 `src/lib/parser.js` 的解析输出。
- `app/src/data/knowledge-map.json`：知识点词表，可用 `scripts/build_knowledge_map.py` 生成。
- 也可通过应用内的「导入题库」功能手动添加题目。

`data/` 目录为题库生成源（PDF 解析脚本输出），同样不入库。

## 功能

- **题库管理**：支持按科目、章节、题型、来源、年份、关键词、知识点筛选；可手动录入/导入；编辑题目全部字段。
- **刷题练习**：章节练习、随机组卷、每日一练、专项练习；单选/多选/判断统一为「选中 → 确认作答 → 出结果」，大题支持文本作答与自评。
- **智能复习**：基于 SM-2-lite 间隔重复算法安排到期题；「今日待复习」只练到期旧题，按逾期天数排序；新题与薄弱知识点按配额补充。
- **知识点体系**：三科 42 章共 224 个知识点，题目自动打标，支持人工校对；统计页按知识点聚合掌握度。
- **统计与分析**：正确率、答题日历、复习量预测、错题本、按科目分析。
- **数据管理**：本地备份/恢复、答题记录删除。

## 目录结构

```
app/                  应用源码（Electron 主进程 + React 前端）
  src/
    components/       界面组件
    lib/              数据层、解析器、SRS 调度、知识点、工具函数
    data/             题库数据目录（需自备，见 .gitignore）
  electron/           Electron 主进程与 preload
  scripts/            回归测试（SRS 排期、判分）
data/                 题库生成源目录（需自备，见 .gitignore）
scripts/              PDF 题库解析与知识点打标脚本
release-v*/           各版本打包产物（未入库，见 .gitignore）
```

题库与知识点词表不随仓库提供，需自行放置到 `app/src/data/`（应用运行时读取）。

## 本地运行

需要 Node.js 18+。

```bash
cd app
npm install
npm run dev        # 开发模式（Vite）
npm start          # Electron 启动
npm run build      # 构建前端
npm run dist       # 打包 Windows 安装包
```

回归测试：

```bash
npm test           # SRS 排期 + 判分逻辑
```

## 技术栈

Electron · React · Vite · IndexedDB · lucide-react · electron-builder

## 说明

- 完全离线，题目与作答数据仅存本机，无账号、无云端同步。
- 题库数据不随仓库提供，源码需在自备题库后才能编译运行。
- 打包产物（exe，单文件常超 100MB）不纳入版本库，需本地执行 `npm run dist` 生成。
