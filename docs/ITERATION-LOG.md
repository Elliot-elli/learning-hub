# 迭代日志

每轮迭代**追加**一条，不修改历史条目。人读版：改了什么、为什么、验收结果。
机器可追溯的部分在 git commit 与 tag 里。

---

## iter-2026-11-24-01 — 学习站重构并合并

**分支**：feature/iter-2026-11-24-01
**版本**：v1.0.0
**合并日期**：2026-11-24
**线上地址**：
- AP：https://learning-hub-ap.pages.dev
- AD：https://learning-hub-ad.pages.dev

### 改动

**新增（源码层，7 个）**

- `content/sites/ap.json`、`content/sites/ad.json` —— 站点配置从代码里抽出来
- `content/modules/*.json`（3 个）—— 题库真源，含 `storeKey` 与 `source` 字段
- `templates/site.html`、`templates/flashcards.html` —— 页面模板
- `assets/js/site.js` —— 侧栏、路由、Review、面包屑、滚动恢复

**新增（共享前端，2 个）**

- `assets/css/shell.css` —— 新外壳
- `assets/js/player.js` —— 闪卡页面包屑与浮动返回键

**重写（共享前端，2 个）**

- `assets/css/theme-flashcards.css` —— 游戏主题覆盖层
- `assets/js/site.js` 的 Review 与滚动逻辑

**重写（构建与校验，8 个）**

- `tools/build.py` —— 按站点配置生成自包含部署单元
- `tools/verify_content.py` —— 题库对账 + 站点隔离
- `tools/verify_baseline.py` —— 引擎 sha256 校验
- `tools/check_css_vars.py` —— CSS 变量可解析性
- `tools/verify_browser.js` —— 浏览器实测
- `tools/verify_file_mode.js` —— `file://` 双击模式实测
- `tools/shots.js` —— 多视口截图
- `tools/legacy/extract_content.js`、`tools/legacy/read_source.js` —— 保留溯源

**删除（26 个）**

旧站遗留的单文件 HTML 页面与内联样式脚本。

**内容未变（4 个）**

- `assets/js/engine.js` —— 闪卡引擎，字节未改
- `assets/css/flashcards.css` —— 游戏样式，字节未改
- `assets/css/tokens.css` —— 设计令牌
- `content/modules/*.json` 的 128 张卡内容

### 原因

- 原站是单文件 HTML，AP 与 AD 混在一个目录里，两站之间存在互相引用的风险。
  改成两个物理隔离的自包含单元后，可以分别发布、分别回滚。
- 题目与界面分离，闪卡引擎可复用到其他题型（Quiz / Matching / MCQ），
  只需新增题库 JSON 与站点配置，不用碰引擎。
- Review 模块保留（原名 Assignments），承载待复查词表与未完成章节。

### 验收

| 校验 | 结果 |
|---|---|
| 题库对账（128 卡 vs 基线） | 逐条一致 |
| 引擎 sha256 | 6 份拷贝一致 |
| 浏览器实测 | 106 项通过 |
| `file://` 双击 | 13 项通过 |
| CSS 变量 | 6 份样式表全部可解析 |
| 两站隔离 | 无交叉引用 |

### 回滚

- `git revert <sha>` 或 `git checkout v1.0.0`
- 合并前的旧站完整副本在 `docs/archive/learning-hub-legacy/`
- 第 1 轮的迭代存档与回滚脚本在 `docs/archive/iter-01/`

---

## iter-2026-11-25-01 — 建仓并接入版本管理

**分支**：main（首次提交）
**版本**：v1.0.0
**日期**：2026-11-25
**线上地址**：
- AP：https://learning-hub-ap.pages.dev（待部署）
- AD：https://learning-hub-ad.pages.dev（待部署）

### 改动

**目录重组**

- `dist/ap/` → `site/ap/`，`dist/ad/` → `site/ad/`（14 个文件各自逐字节未变）
- `CONTEXT.md` 从根目录移入 `docs/`
- 新增 `docs/REPO-SETUP-GUIDE.md`（零基础建仓指引）
- 新增 `docs/ITERATION-LOG.md`（本文件）

**归档（158 个文件）**

- `docs/archive/learning-hub-legacy/` —— 最初的原始站 41 个文件，
  含全网唯一副本 `sq-engine.js`、`sq.css`、`sq-art-history.js`
- `docs/archive/iter-01/` —— 第 1 轮存档 117 个文件，含 `_baseline/` 校验基线与 `rollback.sh`

**工具脚本路径调整（8 处）**

`dist/` 改名 `site/` 会让工具里的硬编码路径失效：

- 6 处 `DIST` 常量：`build.py`、`check_css_vars.py`、`verify_content.py`、
  `verify_baseline.py`、`shots.js`、`verify_browser.js`、`verify_file_mode.js`
- 2 处 `BASELINE_CANDIDATES`：追加 `docs/archive/iter-01/_baseline/learning-hub-v2`

**新增配置文件（3 个）**

- `.gitattributes` —— 锁 LF（含 `*.sh`，防 `rollback.sh` 报 `bad interpreter: /bin/sh^M`）
- `.gitignore` —— **不含 `site/`**：产物入库，Cloudflare 构建命令留空，零云端构建失败点
- `README.md` —— 重写，补入版本管理、部署、回滚章节

### 原因

- 本机 `core.autocrlf=true` 来自 PortableGit 系统级配置，压不住 →
  仓库级 `.gitattributes` 是唯一解法，否则换行符漂移会导致全文件 diff 与产物 md5 变化。
- 产物入库而非云端构建：任意一个 tag 都自带可运行内容，回滚只需 checkout。
- `.gitignore` 刻意不照抄 `museum-site` 仓库 —— 那份忽略 `site/`，本仓库相反。

### 验收

| 校验 | 结果 |
|---|---|
| 题库对账（128 卡 vs 基线） | 逐条一致 |
| 引擎 sha256 | 6 份拷贝一致 |
| 浏览器实测 | 106 项通过 |
| `file://` 双击 | 13 项通过 |
| CSS 变量 | 6 份样式表全部可解析 |
| 产物 md5（重组前后） | 28 个文件逐字节一致 |
| 基线路径反向验证 | 错误路径被正确拒绝 |
| 三个 sq 唯一副本 | md5 与源一致 |

### 回滚

- `git checkout v1.0.0` 后重建并 push
- 重组前的原始目录完整副本在仓库外的 `_prebuild-backup-20261125/`

---

## iter-2026-11-25-02 — 双站上线 Cloudflare Pages + 404 错误页

**分支**：feature/iter-2026-11-25-01
**版本**：v1.1.0
**日期**：2026-11-25
**线上地址**：
- AP：https://learning-hub-ap.pages.dev
- AD：https://learning-hub-ad.pages.dev

### 改动

**新增 404 错误页**

- `templates/404.html` —— 新模板，外壳与 `site.html` 同构，正文静态
- `tools/build.py` —— 加 404 渲染（仿 `flashcards.html` 的先例，不进 `SITE_PAGES`）
- `site/ap/404.html`、`site/ad/404.html` —— 构建产物（各站 14 → 15 个文件）

**新增文档**

- `docs/DEPLOY.md` —— 部署实况、CF 内建行为、三级回滚、踩坑记录

**文档更新**

- `README.md` —— 产物文件数 14 → 15
- `docs/CONTEXT.md` —— 路由表加 404；文件清单补 `templates/404.html`；修正重组时漏改的 `dist/` 旧路径

### 原因

- Cloudflare Pages 没有 `404.html` 时会假定你是 SPA，把拼错的网址**静默送回首页并返回 200**。
  补上之后错网址返回真 404。
- 404 页的正文必须静态：`site.js` 只 `appendChild` 从不清空 `#site-main`，
  且 `data-view="notfound"` 不命中任何视图分支 → 静态内容能存活，`site.js` 一行都不用改。
- 404 模板是**同一份渲进两个站**，所以模板里不能出现任何学科名 ——
  `verify_content.py` 的隔离扫描会查 `ap` 站是否含 "Art History"、`ad` 站是否含 "Social Science"。

### 验收

| 校验 | 结果 |
|---|---|
| 题库对账（128 卡 vs 基线） | 逐条一致 |
| 引擎 sha256 | 6 份拷贝一致 |
| 浏览器实测 | 106 项通过 |
| `file://` 双击 | 13 项通过 |
| CSS 变量 | 6 份样式表全部可解析 |
| 站点隔离（含新 404 页） | 无交叉引用 |
| 文案校验 | 仍 8 处 P1 命中，全在 `engine.js`（404 页贡献 0 条） |
| 产物 md5（重组前后） | 28 个文件逐字节一致 |
| **线上产物 md5（vs 本地）** | **两站各 15 个文件逐字节一致** |
| 线上错网址 | 返回 404（未返回首页） |

### 部署实况

两个 Pages 项目均以 GitHub 集成接入仓库 `Elliot-elli/learning-hub`，
生产分支 `main`，**构建命令留空**，输出目录分别为 `site/ap` 与 `site/ad`。

### 回滚

- `git revert <sha>` 或 `git checkout v1.0.0`
- 平台回退：CF 后台 → 项目 → Deployments → 选旧部署 → Promote to Production
- ⚠️ 平台回退只是止血，必须同时 `git revert` 修代码，否则下次 push 会推回坏版本

---

## iter-2026-11-26-01 — Review Center 重构：把复习从闪卡里拆出来

**分支**：feature/iter-2026-11-26-01
**日期**：2026-11-26
**依据**：`APAD_Learning_Hub_Review_Center_Iteration_Spec.md` V1.0

### 问题

点击 Review 里的任何一条，直接跳进闪卡页，回来时层级错乱；
复习清单本身还嵌在闪卡页内部（游戏内「Review N」按钮 + 章节页「Review list」按钮），
学习、复习、返回三件事互相缠在一起。

### 改动

**新增（源码层，6 个）**

- `assets/js/review-store.js` —— 复习状态服务。折叠旧存档、状态映射、去重、持久化。
- `assets/js/review.js` —— 复习中心页面。URL 路由、学科 Tab、Section 列表、分组清单。
- `assets/js/review-session.js` —— 复习轮次。队列快照、翻面、结果反馈、完成页。
- `assets/css/review.css` —— 复习中心与复习轮次的样式。
- `templates/review-session.html` —— 复习轮次模板（独立版面，同闪卡页的做法）。
- `tools/game-baseline.json` 的 `history` —— 记录引擎改动的原因与新摘要。

**修改（源码层，10 个）**

- `assets/js/engine.js` —— **移除**内嵌复习清单（`reviewView` / `openReview` /
  `closeReview` / `renderReview` / `pendingRound` / `pendingHistory` /
  `markMastered` / `cardByTerm`）。翻卡逻辑、队列算法、进度存档、章节编号、
  `storeKey` 全部未动。`markReviewed`（写 `store.review`）保留 ——
  它是学习路径通往复习路径的唯一通道。
- `templates/flashcards.html` —— 移除复习清单区块与两个入口按钮。
- `assets/js/site.js` —— 侧栏徽标改读复习存档；导出 `window.LH_SHELL`；
  删掉旧的平铺复习列表，改为把 review 视图交给复习中心模块。
- `templates/site.html` —— 加 `@@EXTRA_CSS@@` / `@@EXTRA_SCRIPTS@@` 两个占位。
- `tools/build.py` —— 新页面与新资源的装配；`review.css` 与三个复习脚本入共享资源。
- `tools/verify_baseline.py` —— 期望摘要改读**仓库内**的 `tools/game-baseline.json`
  （契约文件），归档快照降级为「与快照的差异」提示；快照缺失不再报错。
- `tools/verify_browser.js` —— 新增 `testReview()`：复习路径断言
  （最终执行 80 项，两站合计 —— 实测口径见 iter-2026-11-26-03）。
- `tools/verify_file_mode.js` —— 新增 `file://` 下的复习路径 5 项断言。
- `tools/shots.js` —— 复习中心与复习轮次进截图清单；截图前先造出真实数据。
- `docs/CONTEXT.md` / `README.md` —— 路由表、存档契约、文件清单同步。

**产物（构建生成）**

- `site/ap/` 与 `site/ad/` 各 15 → 20 个文件（新增 `review-session.html`
  与 `assets/css/review.css`、三个复习脚本）。

### 信息架构

```
Learning：Overview → Courses → Subject → Flashcards
Review ：Review → Subject → Section → Review list → Review session
```

- Review 入口独立，学科横向排列（Tab），点学科换 Section 列表（不跳页）。
- Review 清单按复习状态分组：`Needs practice` → `Still learning` → `Mastered`（默认折叠）。
- 复习轮次是独立文档，不进闪卡流程；结束后回该 Section 的复习清单。
- 固定父级返回：Review 首页 → Overview；学科页 → Review 首页；
  Section 清单 → 该学科页；复习轮次 → 该 Section 清单。

**卡面朝向：闪卡不动，复习按 §4.4 单独做**（2026-11-26 定稿）。

| | 正面 | 背面 / 揭晓 |
|---|---|---|
| 闪卡页 | 释义 `definition` | 术语 `term`（翻面才看到） |
| 复习轮次 | 术语 `term` | 释义 `definition`（`Reveal answer` 后） |

- 闪卡页**保持产品原样**：`assets/js/engine.js` 与 `assets/css/theme-flashcards.css`
  字节未动，摘要 `59d1293e…`（与朝向试验之前逐字节一致）。
  中间试过把闪卡改成「正面术语、背面释义」，现已整体回滚 ——
  `TERM_FRONT` 常量与 `body.term-front` 覆盖块均已不存在。
- 复习轮次按迭代文档 §4.4 图示：正面显示术语，点 `Reveal answer` 后显示释义。
  它不依赖引擎朝向：读 `review-store.js` 的 `definition(term)`，自己决定正反两面。
- ⚠️ 两条路径**方向相反**。改一侧不会波及另一侧，但也不要指望它们一起变。
- 两条断言各自**对照题库数据**校验（正面必须等于某张卡的 definition，
  翻转后必须等于同一张卡的 term），互不遮蔽 —— 已用「故意改坏引擎」验证过：
  闪卡断言如期 FAIL，复习断言仍为 ok。
- 现状题库是测试内容（后续会导入完整全科题库），不据此推断字段语义。

**一处被测试漏掉的真 bug**：翻面揭晓后，答案框始终是隐藏的 ——
`reveal()` 先取消隐藏，紧接着 `renderCard()` 重建卡片又把它设回隐藏。
断言只查 `textContent`（隐藏元素照样有文本）所以测不出来。
已改为由 `state.revealed` 决定显隐，并把断言升级为**查可见性**。

### 复习状态与持久化

| 项 | 值 |
|---|---|
| 状态存档键 | `lh_review_v1:<site>`（每站一份，与题库内容分开存） |
| 术语主键 | `subjectId\|sectionId\|term`（不只用术语文本） |
| 状态 | `again`（不知道）/ `learning`（不确定、还没稳）/ `mastered`（已掌握） |
| 映射 | Again → `again`；Not sure → `learning`；Got it → `learning`，连续两轮不同轮次答对才 `mastered` |
| 间隔 | Got it 后约 3 天再查（常量在 `review-store.js` 的 `GOT_IT_INTERVAL`，可调） |
| 旧数据 | 引擎的 `store.review` / `store.mastered` **只读折叠**，一个字节都不改 |
| 折叠裁决 | 按时间戳：旧记录不覆盖新记录；重新标记「不知道」会把已掌握术语重新激活 |
| 去重 | 同一术语只有一条当前记录，重复标记是更新而不是插入 |

### 验收

| 校验 | 结果 |
|---|---|
| 题库对账（128 卡 vs 基线） | 逐条一致 |
| 游戏资产 sha256 | 6 份拷贝一致（引擎摘要已按契约更新并留档原因） |
| 浏览器实测 | **170 项通过**（复习路径 80 项，两站合计；`testSite` 90 + `testReview` 80） |
| `file://` 双击 | **23 项通过**（复习路径 10 项，两站各 5） |
| CSS 变量 | 8 份样式表全部可解析 |
| 两站隔离 | 无交叉引用 |
| 截图 | 43 张（含复习中心三屏 × 三档视口） |

### 回滚

- `git revert <sha>` 或 `git checkout v1.1.0`
- 平台回滚：CF 后台 → 项目 → Deployments → 选旧部署 → Promote to Production
- ⚠️ 平台回滚只是止血，必须同时 `git revert` 修代码

---

## iter-2026-11-26-03 — 朝向试验回滚 + 本轮改动清单归档

**分支**：feature/iter-2026-11-26-03
**日期**：2026-11-26
**依据**：`APAD_Learning_Hub_Review_Center_Iteration_Spec.md` V1.0
**提交**：`f90a751`（线上）　|　**标签**：`v1.2.0`

> 本条是 iter-2026-11-26-01 / -02 / -03 三笔的**合并归档**，
> 改动清单以**最终状态**为准。逐笔细节见上文 iter-01 条目与 git 历史。

### 背景：两笔朝向往返

| 笔次 | 提交 | 做了什么 | 结论 |
|---|---|---|---|
| iter-02 | `ea8493d` → `5153bff` | 把闪卡也改成「正面术语、背面释义」，并给 body 加 `.term-front` | ❌ 超范围 |
| iter-03 | `32d36f7` → `f90a751` | 闪卡整体回滚到原朝向；复习保留 §4.4 | ✅ 定稿 |

iter-02 的判断依据是「学习与复习应当同向」。用户澄清后确认为**误解**：
「闪卡别动」= 闪卡字节不许动，复习板块按文档 §4.4 走即可，
**两条路径允许方向相反**。iter-03 随即回滚。

### 回滚做法：整体还原，不是等价重写

```
git checkout 1575853 -- assets/js/engine.js assets/css/theme-flashcards.css
```

`1575853` 是「Review 重构已完成、朝向试验尚未开始」的那一版，
因此还原后**闪卡引擎的字节与朝向试验前逐字节一致**，
且 Review 清单的移除成果完整保留。

| 文件 | 回滚后状态 |
|---|---|
| `assets/js/engine.js` | 与 `1575853` 逐字节一致，sha256 `59d1293e18a408f318d0980f65c0bfbcaa7bf85030442fa19ebde8013ebc465b` |
| `assets/css/theme-flashcards.css` | 与 `1575853` 逐字节一致，`body.term-front` 覆盖块已消失 |
| `TERM_FRONT` 常量 | 已删除 |

> ⚠️ 教训：**「加个开关保持行为相同」不等于「闪卡别动」** ——
> 前者仍改了引擎字节与样式表，属于违约。真正的还原是字节一致。

### 最终卡面朝向

| | 正面 | 背面 / 揭晓 |
|---|---|---|
| 闪卡页 | 释义 `definition` | 术语 `term`（翻面才看到） |
| 复习轮次 | 术语 `term` | 释义 `definition`（`Reveal answer` 后） |

两条路径互不依赖：复习模块读 `review-store.js` 的 `definition(term)`，
自己决定正反面，改一侧不波及另一侧。

### 本轮改动清单（最终状态）

**新增（源码层 5 个）**

| 文件 | 作用 |
|---|---|
| `assets/js/review-store.js` | 复习状态唯一读写入口：折叠旧存档、状态映射、去重、持久化 |
| `assets/js/review.js` | Review 中心页：URL 路由、学科 Tab、Section 列表、分组清单 |
| `assets/js/review-session.js` | 复习轮次：队列快照、翻面、结果反馈、完成页 |
| `assets/css/review.css` | 复习中心与复习轮次样式（沿用现有设计令牌） |
| `templates/review-session.html` | 复习轮次模板（独立版面，同闪卡页做法） |

**修改（源码层 13 个）**

| 文件 | 改动 |
|---|---|
| `assets/js/engine.js` | 移除内嵌复习清单；`markReviewed`（写 `store.review`）保留为学习→复习的唯一通道；**最终字节与朝向试验前一致** |
| `templates/flashcards.html` | 删除复习清单区块与两个入口按钮 |
| `assets/js/site.js` | 侧栏徽标改读复习存档；导出 `LH_SHELL`；旧平铺列表交棒给复习中心模块 |
| `templates/site.html` | 新增 `@@EXTRA_CSS@@` / `@@EXTRA_SCRIPTS@@` 两个占位 |
| `tools/build.py` | 新页面与新资源的装配（`review.css` + 三个复习脚本入共享资源） |
| `tools/game-baseline.json` | 游戏资产基线契约，记录引擎改动原因与摘要 |
| `tools/verify_baseline.py` | 期望摘要改读仓库内契约文件，校验不再形同虚设 |
| `tools/verify_browser.js` | 新增 `testReview()` 复习路径断言 |
| `tools/verify_file_mode.js` | 新增 `file://` 下复习路径 5 项断言 |
| `tools/shots.js` | 复习中心三屏进截图清单，截图前先造真实数据 |
| `docs/CONTEXT.md` / `docs/ITERATION-LOG.md` / `README.md` | 路由表、存档契约、文件清单同步 |

**产物层**：`site/ap/`、`site/ad/` 各 15 → **20 个文件**
（新增 `review-session.html` 与 `assets/css/review.css`、三个复习脚本）。

源码层净变化：**18 个文件，+2275 / −345 行**。

### 新增功能一览

| 功能 | 实现要点 |
|---|---|
| **独立 Review 路径** | `Review → 学科 → Section → 复习清单 → 复习轮次`，五级全是独立文档，不进闪卡流程 |
| **横向学科导航** | 学科以 Tab 并列，点学科换 Section 列表（不跳页），默认选中「有待复习项」的那一个 |
| **按状态分组的清单** | `Needs practice` → `Still learning` → `Mastered`，已掌握**默认折叠** |
| **只收「不知道/不确定」** | 单纯翻卡、返回不入队；闪卡里点 `Not sure` / `I don't know` 才入队 |
| **一术语一条记录** | 重复标记是**更新**状态而非插入；主键 `学科\|章节\|术语`，不只用术语文本 |
| **复习轮次** | 队列快照（刷新不丢进度）→ `Reveal answer` → `Again / Not sure / Got it` → 完成页 |
| **主动回忆** | 正面显示术语，揭晓后给释义（§4.4 图示） |
| **旧数据兼容** | 引擎的 `store.review` / `store.mastered` **只读折叠，一个字节都不改** |
| **侧栏徽标** | 实时显示全站待复习词数，已掌握不计入 |

### 一处数字订正

iter-01 条目里的「复习路径 49 项」与外部文档里的「43 项」**都是错的** ——
那是数静态 `check(` 调用次数的估算，既没考虑两站各跑一次，也没考虑部分断言在条件分支里。

**实测口径**：给 `check()` helper 挂栈回溯，按调用方函数分组计数。

| 套件 | 总数 | 拆分 |
|---|---|---|
| `verify_browser.js` | **170** | `testSite` 90 + `testReview` **80**（两站合计，复习路径） |
| `verify_file_mode.js` | **23** | 复习路径 **10**（两站各 5）+ 其他 13 |

> 探针脚本已删除，未入库。

### 验收

| 校验 | 结果 |
|---|---|
| 浏览器实测 | **170 项通过 / 0 失败**（复习路径 80） |
| `file://` 双击 | **23 项通过 / 0 失败**（复习路径 10） |
| 线上复测 | AP **19/19**、AD **19/19** |
| 线上产物 | 两站各 20 个文件**逐字节一致**（40 个文件全比 md5） |
| 题库对账 | 128 张卡、storeKey、章节数逐条一致，未变 |
| 游戏资产 sha256 | 6 份一致；引擎摘要 `59d1293e…`，朝向试验与回滚在 `game-baseline.json` 的 history 里各留一笔 |
| CSS 变量 | 8 份样式表全部可解析 |
| 两站隔离 | 无交叉引用 |
| **反向验证** | 故意改坏引擎朝向 → 闪卡断言如期 FAIL、复习断言仍 ok |
| 404 | 拼错网址返回真 404（不是首页） |

> 反向验证的价值：朝向断言只比两个字符串不相等的话，两面互换角色也会通过。
> 改成**对照题库数据**校验（正面必须等于某张卡的 definition，翻转后必须等于同一张卡的 term），
> 才成为能证伪的判据。

### 仍需人工决策 / 未完成

1. **Review 首页移除了「Unfinished chapters」面板** —— 它讲的是学习进度，混在复习路径里会让两条路径纠缠，与 §13 的分工冲突；进度信息在 Courses 科目进度条与 Overview 仪表盘仍在。
2. **`Again` 在本轮内回队一次**（非无限重复），`Got it` 的间隔为 3 天常量（写在 `review-store.js` 顶部，可调）—— 按规范做的简化。
3. **Super Quiz 已于更早迭代删除**，仓库中不存在该模块，本次无从影响 ——「不影响 Super Quiz」这条自动满足。
4. **未做**：`docs/DEPLOY.md` 未更新（页面表变了但流程没变）；未配 `_redirects` / `_headers`；未做微信端专项适配（`*.pages.dev` 在微信 UA 下被平台拦截，是既有平台行为）。
5. **正式对外前建议配自定义域名** —— `*.pages.dev` 在微信内会被平台拦截。

### 回滚

- `git revert <sha>` 或 `git checkout v1.2.0`
- 平台回滚：CF 后台 → 项目 → Deployments → 选旧部署 → Promote to Production
- ⚠️ 平台回滚只是止血，必须同时 `git revert` 修代码

---

## iter-2026-11-27-01 — V2.1：侧栏红点、品牌区、返回按钮、Overview 进度面板

**分支**：feature/iter-2026-11-27-01
**需求**：Learning Hub V2.1 产品迭代需求文档 §2.1–§2.4 + §三 全局约束
**提交**：`105c426`（feature）→ `a626e1a`（补线上验收脚本）→ `f18e31c`（main 合并）
**标签**：v1.3.0
**合并日期**：2026-12-10
**线上地址**：
- AP：https://learning-hub-ap.pages.dev
- AD：https://learning-hub-ad.pages.dev

### §2.1 侧栏消息红点：读过的就不再亮

**问题**：红点用的是「未读集合」模型，与复习状态机耦合，两处时间戳精度不同（秒 / 毫秒），
导致同一批术语被重复计数或漏计。

**改法**：换成「**已报告标记签名**」模型，与复习状态解耦。

- 存档键 `lh_notify_v1:<siteId>`，值 `{ v:1, reported:{ <termKey>: "<state>@<ts>" } }`
- `flagScan()` 遍历 `eachSection` → `deckArchive(section).review`，产出 `{key, termId, sig}`
- `unreadTotal()`：`reported[key] === sig` 跳过；`statuses[termId] === 'mastered'` 再跳过
- `markAllSeen()`：把当前所有 flag 的签名写进 `reported`
- 引擎重新标记同一术语 → `ts` 变 → 签名变 → 红点重现（实测：重标 1 个 → 徽标 `'1'`）

**触发点**：点击侧栏 Review 入口即消除并标记已读；刷新、切页、重进站都不再出现。
Review 页加载时也会标记（该页就是读消息的地方）。

### §2.2 侧栏顶部品牌区

- `brand` 由 `<a>` 改为 `<div>`：无 href、无点击、不重载，纯装饰
- 删除 `.brand-sub`（AP / AD 标识文字）
- `.sidebar` 收紧：`gap:22px→18px`、`padding:22px 18px→20px 18px`

### §2.3 Flashcards 返回按钮统一

**问题**：闪卡页存在**两个返回图标**，行为还不一致。根因是 `player.js` 把引擎自己的
三个按钮（`#levelsBackBtn` / `#levelsExitBtn` / `#summaryLevelsBtn`）也改成了箭头，
但这三个按钮其实是**页内视图切换**（章节列表 → 起始屏 / 本轮 → 退出弹层 / 结算 → 章节列表），
与「离开页面」不是一回事。

**改法**：

- 页面级返回**只留一个**：浮动的 `.game-back` 箭头，四个视图位置不变
- 引擎三个按钮**改回文字**（`Start screen` / `Exit` / `Chapters`）——
  引擎的 `flashcards.css` 本来就是为文字按钮设计的（pill 样式），改回即复原上游设计
- `.game-back` 指向 `subject.html?subject=<id>&section=<sectionId>`：
  返回上一层级（学科页）并定位到来源 Section，**不跳 Overview**
- 学科页对应 Section 行加 `.is-current` 高亮
- 移动端删掉 `.view .levels-exit{left:calc(14px + 40px)}`——它把 Exit 挤到浮动箭头旁边，
  正是截图里两个图标重叠的原因

**顺带修的真 bug**：引擎只在 `confirmExit()` 里写 `store.progress`，
点页面返回键直接跳转 → **本轮进度丢失**。现在 `player.js` 在 `pagehide` 与返回键 click
两处补写，格式与引擎 `saveProgress()` 完全一致（`remaining` / `known` / `uncertain` /
`unknown` / `reviewed` / `ts`）。

### §2.4 Overview：Performance 与 Cards by Subject 合并

- 删掉独立的「Cards by subject」面板
- Performance 成为唯一进度面板：上 = 整体进度（`Total Cards` / `Completed Cards` /
  `Overall Progress` 百分比 + 进度条），下 = `Subject Breakdown`（每学科独立
  完成数 / 总数 / 百分比 + 横向进度条）
- 学科从 `LH_SITE` 动态读取，不硬编码
- 删除已无引用的 `gauge()` / `cardBars()` 与对应 `.gauge*` / `.chart*` 样式

**Completed Cards 口径**（不改原有状态体系）：引擎的完成判定是**章节级** `store.cleared`
——一章只有全部卡片答完「I know」才 cleared，记录里带 `known` 数。
站点据此派生卡片级完成数：`cleared` 里每个章节对应的卡数（`chapterCards`），
旧存档（无 `chapterN` 形式）回退用记录自带的 `known`。全程只读引擎自己写的存档，
不新建数据源。

### 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/js/review-store.js` | 红点模型重写 |
| `assets/js/site.js` | 红点读取 / 品牌区无关项 / Overview 面板重构 / Section 高亮 |
| `assets/js/player.js` | 返回控件统一 + 进度补写 |
| `assets/css/shell.css` | 品牌区收紧 / `.section-row.is-current` / Performance 面板样式 |
| `assets/css/theme-flashcards.css` | 删 `.is-icon` 圆形样式与移动端 Exit 偏移 |
| `templates/site.html`、`templates/404.html` | 品牌区改非交互、删副标 |
| `tools/verify_browser.js` | 断言更新到新语义（198 项） |
| `tools/verify_flashcard_back.js` | 新增：返回控件专项（30 项） |
| `tools/verify_overview_progress.js` | 新增：Overview 进度面板专项（26 项） |

### 验收结果

| 校验 | 结果 |
|---|---|
| `tools/build.py` | ✅ 两站各 14–22 文件重写 |
| `tools/verify_content.py` | ✅ 128 卡逐条对账 · storeKey 与章节数未变 · 站点隔离 |
| `tools/verify_baseline.py` | ✅ 6 份游戏资产 sha256 一致 |
| `tools/check_css_vars.py` | ✅ 8 份样式表变量全部可解析 |
| `tools/verify_browser.js` | ✅ 198 passed, 0 failed |
| `tools/verify_file_mode.js` | ✅ 23 passed, 0 failed |
| `tools/verify_flashcard_back.js` | ✅ 全部通过（AP + AD） |
| `tools/verify_overview_progress.js` | ✅ 全部通过（AP + AD） |
| `check_copy.py`（文案） | ✅ 12 项全 PASS |

**反向验证**（判据能否证伪）：

| 注入的缺陷 | 结果 |
|---|---|
| 移除全部进度保存路径 | ✅ 精确 FAIL 6 条 |
| 引擎按钮改回箭头 | ✅ 精确 FAIL 4 条（页面上出现 4 个箭头） |
| `completedCards` 恒为 0 | ✅ 精确 FAIL 2 条 |
| 学科硬编码为第一个 | ✅ 精确 FAIL 1 条 |
| 侧栏点击不标记已读 | ✅ 精确 FAIL 2 条 |

### 本轮未做（有意排除）

- ❌ 不改 `engine.js` / `flashcards.css` 字节 —— sha256 基线保护，只在
  `player.js` / `theme-flashcards.css` 层处理
- ❌ 不动 `storeKey`、章节编号、复习存档格式 —— 跨版本契约
- ❌ 不新建 Section 页面 —— 现有架构里 Section 是学科页上的一行，不是独立文档
  （`docs/CONTEXT.md` §2.5 已拍板）；返回时用 `?section=` 定位到对应行
- ❌ 不给 Courses 页加返回 Overview —— Courses 是侧栏三个并列一级页之一
  （`docs/CONTEXT.md` §2.4 已拍板），加返回会与之矛盾

### 收尾总结

**主要工作**：在 `feature/iter-2026-11-27-01` 分支完成 V2.1 需求 §2.1–§2.4 四项改动，
经 Preview 与生产双站验收后合并 main，并打标签 `v1.3.0`。

**关键变更与成果**：

| 项 | 成果 |
|---|---|
| §2.1 侧栏红点 | 换成「已报告标记签名」模型 —— 读过就不再亮，只有新未读消息才重现 |
| §2.2 品牌区 | 改非交互 `<div>`、删 AP/AD 副标、侧栏纵向空间收紧 |
| §2.3 返回按钮 | 页面级只留 1 个箭头；引擎页内按钮改回文字；顺带修复「离开丢本轮进度」真 bug |
| §2.4 Overview | Performance 成为唯一进度面板（整体 + 学科细分），删独立 Cards by subject 板块 |

**验证情况**：静态校验 4 项全绿（build / content / baseline / css-vars）；浏览器断言
**277 项全绿**（198 + 23 + 30 + 26）；文案检查 12 项 PASS；线上两站产物 md5 逐字节比对
**22/22 一致**；5 组缺陷注入均被断言精确抓住 —— 判据可证伪，不是空断言。

**遗留跟进**：

1. 需求表的「Overview → Courses → Subject → Section → Flashcards」五级层级未完全落地 ——
   Section 仍是学科页上的一行，返回用 `?section=` 定位而非独立页面（§2.5 已拍板）。
   若后续要独立 Section 页，须先改架构约定再动代码。
2. Courses 页未加「返回 Overview」—— 它是侧栏三个并列一级页之一（§2.4 已拍板），
   若要调整需同步推翻该约定。
3. `lh_notify_v1:<siteId>` 是**新增独立键**，未与 `fx_fc_v1:<module>` 打通；
   跨站 / 跨设备同步不在本轮范围。
4. 引擎 `engine.js` 相对基线存在 2026-11-26 的既有差异，本轮未触碰基线；
   下轮若要改引擎行为，需先重算 sha256 并在 `tools/game-baseline.json` 写明理由。
5. `docs/RESUME-2026-12-10.md` 为本轮续接备忘；下轮开工前先读 `docs/CONTEXT.md`
   确认已拍板决定是否仍成立。

---

## iter-2026-12-11-01 — V2.2：Resume 回退、已掌握保留、返回入口唯一

> 本轮三项需求来自用户现场反馈，验收标准由用户给出。
> 分支 `feature/iter-2026-12-10-01`（自 main `9b2935f` 切出）。

### §1 闪卡返回逻辑 Bug（Resume 后「返回上一张」没反应）

**现象**：点第一张闪卡 → 退出 → Resume 后重新进入未完成闪卡页 → 点「返回上一张」图标失败。

**根因（三处，缺一不可）**：

1. `saveProgress()` 只存了队列与计数，**没存导航栈** `state.trail`；
2. `restoreProgress()` 不读回 trail → 续学后栈里只有一条 → `prevBtn` 恒 `disabled`；
3. `player.js` 是**第二个进度写者** —— 它写的记录没有 trail，
   还会在离开页面时把引擎写好的记录整个覆盖掉。

**改法**：与游戏生成技能上游同源实现逐字对齐 ——
`packTrail`/`unpackTrail` 存读栈（尾部只留 30 条，防止 localStorage 配额被无界写爆）、
`restoreProgress` 把栈末条改写成当前状态（否则 prev 弹回的是同一张卡，看着像「点了没反应」）、
`startLevel` 只在栈为空时压栈、`finish()` 通关时清掉续学存档、
结算页 `Play again` 走 `startLevel(id, {fresh:true})` 从第 1 张重开。
`player.js` 不再自己写进度，改为调用引擎暴露的 `saveProgress` —— **进度只有一个写者**。

**顺带两处站点层改动**：`openExitDialog` 支持传入「确认之后做什么」的回调；
`levelsExitBtn` 的绑定改为空值保护（页面只保留一个返回入口时它不在页面里）。

### §2 Review 的「已掌握」列表

**现象一：复习过的单词直接消失，未保留到已掌握列表。**

根因不是状态机本身，而是**快照没清**：`review-session.js` 的 `lh-session:` 快照
在轮次结束后仍然留着，下一轮 `restoreRound()` 沿用同一个 `roundId`，
`applyResult` 里的 `consecutiveCorrect` 于是永不递增 —— 实测跑完两轮，
两个词仍是 `learning / 2 次作答 / 连续正确 1 次`，已掌握列表始终是空的。

**改法**：

- 轮次结束就清快照，下一轮自然拿到新的 `roundId`；
- **掌握判定改为「这一轮没答错过，答对即掌握」**（旧规则要两轮都对才算，
  代价是复习一轮后词仍然只停在 `Still learning`，用户看到的正是「复习完就消失」）。
  本轮内刚答错又答对的词不算掌握，等下一轮；
- 记录里新增 `masteredAt` 时间戳：**已掌握的词留在已掌握列表里** ——
  之后即使被引擎重新标记、或复习时答错，也不会从列表里消失。
  三组因此改为互斥：已掌握的词不再出现在 Needs practice / Still learning，
  但复习队列仍会带上它，「Start review」上的计数改成队列的实际长度；
- 点已掌握列表里的词也能复习 —— **点名的词一定会进这一轮**（旧实现里
  已掌握的词不在队列中，点它会走到一个空的轮次）。

**现象二：已掌握列表的入口不够明显。**

折叠头本身就是那个矩形，但样式上没有任何「这是个可按的东西」的提示。
CSS 里那条下箭头规则（`.review-mastered summary .review-group-head::after`）
**选择器根本不匹配** —— summary 自己就是 `.review-group-head`，没有该后代，
实测页面上从来没有过箭头（`::after` 的 content 是 `none`）。

**改法**：删掉那条失效规则与原生 marker，折叠头改成有边框、有底色、
有 hover 与焦点态的矩形，右端写 `Show` / `Hide`（纯 CSS，不加 JS）。
展开收起仍由 `<details>` 承担。

### §2b 复习清单改成两栏（用户验收后追加）

> 用户在预览站验收时的反馈：**「复习之后我又找不到我的复习清单了，
> 复习过的词汇，就算掌握了，也要呈现在列表中，标注已复习；
> 和新出现的未复习的列表 list 区分。」**

**根因（不是「折叠得太隐蔽」，是整块列表被换掉了）**：
`renderSubject()` 在「待复习数 = 0」时直接 `return`，把章节列表整块换成
「All clear / No terms waiting for review.」空状态。
于是复习一轮之后：学科 Tab 上的数字变成 0、章节行不见了、
已复习的词一条都不显示 —— 学习者既回不去，也看不到自己复习过什么。

**改法**：

1. **学科页永远显示章节行**。只有「这个学科一个字都没有」时才给空状态；
   待复习数归零时给的是「All reviewed」提示，复习记录仍在下面。
2. **章节清单改成两栏**，按「有没有被复习过」分，而不是按掌握程度分：
   - `Not yet reviewed` —— 引擎标记过、还没在复习轮次里答过的词；
   - `Reviewed` —— 答过的词（含已掌握的），**逐个带标签**：
     `Reviewed · Mastered` / `Reviewed · Needs practice` / `Reviewed · Still learning`，
     未答过的词带 `To review`。
3. **计数口径分清**：学科 Tab 与章节行的数字 = **清单里的词数**
   （复习完不再是 0）；`Start review` 按钮上的数字 = **这一轮要问的词数**。
4. 「已复习」的判定落进存档：每条记录记 `sessionReviews` 与 `lastSessionAt`，
   引擎的标记（`source: 'learning'`）不算「复习过」。
   旧档没有这两个字段时，从 history 里有没有非 learning 来源的条目回推。

**这一版取代了 §2 里的「Mastered 折叠矩形」**：
词条不再藏在一个需要点开的折叠块里，而是直接列出来并带标签 ——
用户要的就是「看得见」，折叠反而是「找不到」的来源。

### §3 返回交互统一

**现象**：闪卡页同时有左上角浮动箭头与右上角 `Exit` 药丸；开始屏的面包屑可点。

**改法**：

- 模板里删掉 `#levelsExitBtn`，**页面上只剩浮动圆键一个「返回上一级」入口**；
- 圆键在游戏进行中先弹退出确认层（复用引擎的 `#exitMask`），确认后离开这一页，
  其余视图直接离开。确认层的「Keep going」留在本轮，「Leave」保存进度后走；
- 开始屏的面包屑改为**纯文本**：面包屑只说明位置，离开页面只有一个入口。

### §3b 章节列表的「Start screen」也撤下（用户验收后追加）

**现象**：用户验收预览站时指出，章节列表（Choose a chapter）视图左上角
同时有浮动圆箭头和引擎自己的 `Start screen` 药丸 —— 两个控件做同一件事，
且位置相邻。「只保留一个返回入口」这条要求在章节列表上没有落实。

**改法**：

- 模板删掉 `#levelsBackBtn` 与它所在的 topbar，**章节列表上只剩左上角那个浮动圆键**；
  浮动圆键仍是「返回上一级」的唯一入口（指向学科页）。
- 引擎里对 `#levelsBackBtn` 的绑定改为空值保护（与 `#levelsExitBtn` 同款处理，
  元素不存在时不报错）；`mountHubLinks` 里往该按钮旁边塞「Hub」链接的分支一并删除
  —— 那是往引擎返回键旁边加第二个出口，与单一入口的要求冲突。
- `theme-flashcards.css` 删掉 `.view .topbar{padding-left:…}` —— 那条规则本来是
  给引擎的返回键让位，键没了，规则成了死代码。
- 引擎自己的按钮只剩结算页的 `Chapters`（页内视图切换，文字标签）。
  它不与箭头竞争：位置在结算页底部动作区，不是左上角。

**引擎摘要**：`d8d5bebd…` → `181e7d13…`，history 写明改动与原因。

### §3c Leave 的落点层级修正 + 开始屏去掉路径行（用户第二次验收后追加）

**现象一**：闪卡页里点返回箭头 → 弹「Leave this chapter?」→ 点 Leave，
**直接跳到学科页**（截图里是 Science 的 Section 列表），跳过了闪卡页内部的
「Choose a chapter」这一级。

**根因**：上一轮（§3）为了「圆键在游戏中确认后离开这一页」，给引擎的
`openExitDialog` 加了 `after` 回调，把引擎原生的
`confirmExit()`（存进度 + 回章节列表）改成了跳学科页。
**引擎上游本来就没有这个回调** —— 上一轮是站点层自己加的。

**改法**：

- 引擎撤掉 `after` 回调与 `exitAfter` 变量，`openExitDialog()` 恢复上游形态，
  `confirmExit()` 只做一件事：存进度并回章节列表 —— 与上游模板逐字一致。
- `player.js` 的圆键在游戏中调 `hub.openExitDialog()`（不传回调）。
- **落点按「页内层级」算**：轮次 → 章节列表（那一章带 `Resume`）；
  再按一次圆键才离开这一页到学科页。弹层文案本来就写着
  「进度会保存，之后可以继续」，对应的正是章节列表上带 `Resume` 的那一章。
- 引擎摘要 `181e7d13…` → `76bb2354…`，history 写明改动与原因。

**现象二**：闪卡开始屏「Flashcards」大标题**上方有一行小字**
`Courses / Science / Section 1`（截图 2），要求删掉，且
**后续导入的新闪卡也不能有这一行**。

**根因**：那行字是**站点层加的**，不是游戏资产带的 ——
上游 skill 模板（`templates/base_levels.html`）的欢迎视图里只有标题
与一行学科名占位，根本没有面包屑节点。

**改法**：

- 模板删掉 `<nav id="gameCrumbs">`，`player.js` 删掉填它的整段代码，
  `theme-flashcards.css` 删掉已成死代码的 `.crumbs-game` 规则。
- **后续导入的新闪卡不会有这一行**：模板与 `player.js` 都是站点层的共用文件，
  站点壳只渲染一次 `flashcards.html`，题库以 JSON 进来，
  新题库不会自带任何路径行。

### 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/js/engine.js` | 续学导航栈、Play again 起点、退出弹层回调、空值保护、对外暴露 `saveProgress` / `openExitDialog`；**撤掉 `after` 回调恢复上游语义** |
| `assets/js/player.js` | 进度改为委托引擎写（单一写者）；面包屑去链接；浮动返回键接退出弹层；**删掉路径行生成代码** |
| `assets/js/review-session.js` | 轮次结束清 `lh-session:` 快照 |
| `assets/js/review-store.js` | 掌握判定、`masteredAt` 保留、`sessionReviews` 记录「复习过」、历史条目标来源、分组与计数口径、队列点名 |
| `assets/js/review.js` | 学科页永远显示章节行；章节清单改两栏；每词带状态标签；待复习计数改为队列长度 |
| `assets/css/review.css` | 删失效箭头规则与折叠矩形；新增词条状态标签样式 |
| `assets/css/theme-flashcards.css` | 面包屑配色（`crumb-text`）、注释同步；删死代码 `.view .topbar` 偏移；**删死代码 `.crumbs-game`** |
| `templates/flashcards.html` | 删 `#levelsExitBtn`；删 `#levelsBackBtn` 与其 topbar；**删 `#gameCrumbs` 路径行** |
| `tools/game-baseline.json` | 引擎摘要 `59d1293e…` → `d8d5bebd…` → `181e7d13…` → `76bb2354…`，history 写明改动与原因 |
| `tools/verify_v22_interactions.js` | **新增**：本轮三项需求专项断言；**加 Leave 落点与「标题上方无元素」判据** |
| `tools/verify_v22_negatives.py` | **新增**：缺陷注入反向验证（**12 组**） |

### 验收结果

| 校验 | 结果 |
|---|---|
| `tools/build.py` | 两站构建通过，产物 28 个文件 |
| `tools/verify_content.py` | 128 卡逐条对账通过，storeKey 与章节数未变，站点隔离成立 |
| `tools/verify_baseline.py` | 6 份引擎/样式副本摘要一致；引擎摘要已重算为 `76bb2354…` |
| `tools/check_css_vars.py` | 8 个样式表的变量全部可解析 |
| `tools/verify_v22_interactions.js`（**新增**） | **全绿** —— 覆盖三项需求 + Leave 落点 + 标题上方无元素 |
| `tools/verify_v22_negatives.py`（**新增**） | **12 组缺陷注入全部被抓住** —— 判据可证伪 |
| `tools/verify_browser.js` | 全绿 |
| `tools/verify_file_mode.js` | 23 项全绿（`file://` 双击打开） |
| `tools/verify_flashcard_back.js` | 全绿 |
| `tools/verify_overview_progress.js` | 全绿 |
| 文案检查 | 本轮改动文件零违规（存量违规都在 `docs/archive/` 与旧部署文档里） |

**12 组缺陷注入**分别打坏了：trail 不入档、trail 不读回、轮次快照不清、
答对不判掌握、已掌握词被重新标记后消失、章节行被空状态换掉、
已复习栏整个不渲染、`Exit` 按钮放回页面、章节列表放回自己的返回键、
标题上方的路径行加回来、Leave 改成跳学科页、离开本轮不再询问 ——
每一次对应的断言都报 FAIL。

**视觉复核**（截图逐张看过）：复习清单两栏（桌面 + 390px 手机，标签不溢出、
文字自动换行）、复习完后的学科页（章节行仍在、Tab 计数不再是 0）、
**开始屏（标题上方已无路径行）**、游戏视图（只剩左上角一个箭头）、退出确认层、
**Leave 之后落在「Choose a chapter」且那一章带 `Resume` 标记**。

> §2 里的「Mastered 折叠矩形」已被 §2b 的两栏结构取代，
> 截图里的折叠矩形是那一版的中间状态。

### 本轮未做（有意排除）

- ❌ 闪卡卡面本身的「点击翻面」没有改成按钮 —— 那是引擎的核心交互，
  上游契约如此；需求说的「开始界面」是开始屏（Start screen），它上面没有卡。
- ❌ 复习轮次页的「点击卡片揭晓」没有删 —— 那一页有显式的 `Reveal answer` 按钮，
  但卡片点击揭晓是复习页的既有手感，不在本次三项需求范围内。
- ❌ 已掌握记录没有反向写回引擎的 `store.mastered` —— 引擎只写 `store.review`，
  `store.mastered` 是旧版字段，保持只读，学生的旧存档不受影响。
- ❌ 没有做多设备 / 跨站同步 —— `lh_review_v1:<siteId>` 仍是本机 localStorage。

---

## 附录 · iter-2026-11-25-02 改动速查

> 本节是本轮迭代的清单速查，供日后回溯。完整叙述见上文 iter-2026-11-25-02 条目。

### 已修改与新增的文件（8 个）

| 文件 | 动作 | 说明 |
|---|---|---|
| `templates/404.html` | **新增** | 404 模板。外壳与 `site.html` 同构，正文静态 |
| `tools/build.py` | 修改 +10 | 加 404 渲染（仿 `flashcards.html` 先例，不进 `SITE_PAGES`） |
| `site/ap/404.html` | **新增** | AP 站产物（14 → 15 个文件） |
| `site/ad/404.html` | **新增** | AD 站产物（14 → 15 个文件） |
| `docs/DEPLOY.md` | **新增** | 部署实况、CF 内建行为、三级回滚、9 条踩坑 |
| `README.md` | 修改 | 产物文件数 14 → 15 |
| `docs/CONTEXT.md` | 修改 | 路由表加 404；文件清单补模板；修正漏改的 `dist/` 旧路径 |
| `docs/ITERATION-LOG.md` | 修改 | 本条目 |

### 新增功能

| 功能 | 说明 |
|---|---|
| **404 错误页** | 错网址返回真 404 + 可读提示，不再静默送回首页 |
| **Cloudflare Pages 双站部署** | AP / AD 各自独立上线，GitHub 集成自动部署 |
| **分支预览机制** | `feature/*` 自动出 Preview 地址，改坏不影响生产 |
| **三级回滚** | 平台回退 / `git revert` / `git checkout tag` |
| **部署文档** | `docs/DEPLOY.md`，含踩坑记录 |

### 值得注意的地方

**1. 404 模板不能出现学科名**
`verify_content.py` 的隔离扫描会查 `ap` 站是否含 "Art History"、`ad` 站是否含 "Social Science"。
同一份模板渲进两个站 → 写死学科名会让另一站直接 FAIL。（HTML 注释也不豁免。）

**2. 文案不能嵌 `<a>` 标签**
校验器 R10 按**文本节点**逐段判定，嵌标签会把句子拆散，
「Pick a subject from」这段 wc≥3 但无触发词 → FAIL。
现用文案：`Start from Overview, or open Courses to pick a subject.`

**3. `site.js` 一行未改**
`data-view="notfound"` 不命中任何视图分支即天然兼容；site.js 只 `appendChild` 从不清空 `#site-main`，
静态正文能存活。零 CSS 改动（复用 `.empty` + `.panel`）。

**4. 404 页必须由 `build.py` 生成**
`build.py` 不清空输出目录。手工投放 `site/ap/404.html` 不会被覆盖，但下次 build 也不会重新生成
→ 产物脱离真源，违反「`site/` 全部是编译产物」的不变量。

**5. Pages 会把 `.html` 308 剥离**
`/flashcards.html` → `/flashcards`，但 **query 完整保留**（`?m=xxx` 不丢）。
⚠️ 下载线上 HTML 必须 `curl -L`，否则拿到空文件。

**6. 没有 `404.html` 时 Cloudflare 假定你是 SPA**
把拼错的网址送回 `/` 并返回 200。补上 `404.html` 后才返回真 404。

**7. 构建命令留空是对的**
产物 `site/` 已入库 → Cloudflare 直接发成品，没有「云端构建失败」这个失败点。
（与 `museum-site` 相反：那个仓库产物不入库，必须填构建脚本。）

### 本轮未做（有意排除）

- ❌ 不配 `_headers`（缓存）—— 默认 `max-age=0` + ETag，回滚才可靠
- ❌ 不配 `_redirects` —— MPA + query 路由，不需要
- ❌ 不加 `develop` 分支 —— 实测 `museum-site` 的 develop 建完即废弃（落后 main 8 个提交、独有提交 0 个）；
  迭代分支已承担隔离职责，CF Preview 已提供验证环境
- ❌ 不改 `engine.js` / `flashcards.css` 字节、不动 `storeKey` 与章节编号（跨版本契约）

### 版本与回滚

| 项 | 值 |
|---|---|
| 提交 | `40a012d`（feature）→ `7f89aa0`（main 合并） |
| 标签 | `v1.1.0` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.0.0` |

---

## 附录 · iter-2026-12-11-01（V2.2）改动速查

> 本节是 V2.2 这一轮的文件与功能清单速查，供日后回溯。完整叙述见上文
> `iter-2026-12-11-01 — V2.2` 条目（含 §2b 两栏清单、§3b 撤下 `Start screen`、
> §3c Leave 落点修正与去路径行三次验收追加）。

### 已修改与新增的文件

**真源（6 个文件）**

| 文件 | 动作 | 说明 |
|---|---|---|
| `assets/js/engine.js` | 修改 | 续学导航栈入库/读回（`packTrail` / `unpackTrail` / 末条改写）；`startLevel(id, {fresh:true})` 让结算页「Play again」从第 1 张重开；`finish()` 通关时清续学存档；退出键与章节返回键改空值保护；删掉往引擎返回键旁塞「Hub」链接的分支；**恢复上游退出语义**（`confirmExit()` 存进度并回章节列表） |
| `assets/js/player.js` | 修改 | 进度写入改为委托引擎（收敛为单一写者，带 trail）；浮动圆键改为按视图判断去向（游戏中先弹退出确认层，其余视图直接离开）；删掉路径面包屑的生成代码；引擎按钮映射去掉 `levelsBackBtn` |
| `assets/js/review-session.js` | 修改 | 轮次结束清掉 `lh-session:` 快照 —— 否则下一轮沿用同一 `roundId`，`consecutiveCorrect` 永不递增 |
| `assets/js/review-store.js` | 修改 | 掌握判定改为「本轮没答错过即掌握」；新增 `masteredAt`（曾经掌握过的戳，已掌握词不再消失）与 `sessionReviews` / `lastSessionAt`（区分「复习过」与「刚出现」）；历史条目标来源（`session` / `learning`）；分组与计数口径统一；队列支持点名 |
| `assets/js/review.js` | 修改 | 学科页永远显示章节行（待复习为 0 时不再拿空状态顶掉列表）；章节清单改两栏；每词带状态标签；「Start review」计数改为队列实际长度 |
| `templates/flashcards.html` | 修改 | 删掉 `#levelsExitBtn`（游戏页右上角 Exit）、`#levelsBackBtn` 与其 topbar（章节列表 Start screen）、`#gameCrumbs`（标题上方的路径行） |

**样式（2 个文件）**

| 文件 | 动作 | 说明 |
|---|---|---|
| `assets/css/review.css` | 修改 | 删掉从未生效的下箭头规则（选择器不匹配，页面上从来没有过箭头）；新增词条状态标签样式 |
| `assets/css/theme-flashcards.css` | 修改 | 删掉两处死代码（`.view .topbar` 偏移、`.crumbs-game` 规则）；注释与实现同步 |

**校验与基线（5 个文件）**

| 文件 | 动作 | 说明 |
|---|---|---|
| `tools/game-baseline.json` | 修改 | 引擎摘要 `59d1293e…` → `d8d5bebd…` → `181e7d13…` → `76bb2354…`；`history` 逐条写明改动与原因 |
| `tools/verify_v22_interactions.js` | **新增** | V2.2 专项断言 **80 项** —— 覆盖三项需求 + 两次验收追加的全部验收标准 |
| `tools/verify_v22_negatives.py` | **新增** | 缺陷注入反向验证 **12 组** —— 证明判据可证伪 |
| `tools/verify_browser.js` | 修改 | 断言口径随行为更新（引擎按钮标签、返回控件命中测试、Leave 落点） |
| `tools/verify_flashcard_back.js` / `tools/verify_deployed.js` | 修改 | 同上（Leave 落点改为「落在章节列表」而非「跳到学科页」） |

**文档与产物**

| 文件 | 动作 | 说明 |
|---|---|---|
| `docs/CONTEXT.md` | 修改 | §2.6 返回控件约定三次修订；§11「已掌握是留下来的记录」；新增 3 条踩坑判据 |
| `docs/RESUME-2026-12-11.md` | **新增** | 本轮的续接备忘 |
| `docs/ITERATION-LOG.md` | 修改 | 本条目 |
| `site/ap/**`、`site/ad/**` | 重新生成 | 构建产物随真源同步，AP / AD 各 20 个文件 |

### 新增功能

| 功能 | 说明 |
|---|---|
| **Resume 后可回退** | 退出后再进，「返回上一张」按钮恢复可点，能真正回到上一张卡；Progress / Known 计数在退出与恢复后保持正确 |
| **续学导航栈** | 进度记录里带上最近 30 步的导航栈（`trail`），续学时读回并把末条改写成当前状态 |
| **Play again 从头开始** | 结算页重玩不再接着上次的剩余队列跑（`startLevel(id, {fresh:true})` + `finish()` 清存档） |
| **复习清单两栏** | 清单按「有没有被复习过」分栏：`NOT YET REVIEWED` / `REVIEWED`，逐词带状态标签 |
| **已复习的词留在页面上** | 复习过的词不再消失，每词标注 `To review` / `Reviewed · Mastered` / `Reviewed · Needs practice` / `Reviewed · Still learning` |
| **已掌握不可消失** | 记录里存 `masteredAt` 戳，之后即使被重新标记或复习时答错，仍留在已复习栏里 |
| **点名必进这一轮** | 点已掌握的词去复习，它一定会被排进队列（旧实现会走到一个空的轮次） |
| **单一返回入口** | 闪卡页每个视图只有左上角一个圆箭头；引擎自己的按钮只剩结算页的 `Chapters`（页内切换，在底部动作区） |
| **开始屏去可点层级** | 开始屏无面包屑链接、标题上方无路径行 —— 路径行是站点层加的，后续导入的新闪卡不会自带 |
| **Leave 落点修正** | 退出确认后停在闪卡页内的「Choose a chapter」（那一章带 `Resume`），不再越级跳到学科页 |

### 值得注意的地方

**1. 三个根因都在「写者」和「快照」上，不在 UI 上**
Resume 失效的根因是 `player.js` 是**第二个进度写者**，它写的记录没有 trail，还会覆盖引擎写的；
已掌握词进不去的根因是轮次快照没清、下一轮沿用同一个 `roundId`。
→ **修 UI 之前先查「谁在写这份数据」和「这个 id 会不会被复用」。**

**2. 「只有一个返回入口」要按视图查，不是按整页查**
删掉游戏页右上角的 `Exit` 之后，章节列表左上角还剩引擎自己的 `levelsBackBtn`（站点层显示为 `Start screen`）——
两个控件做同一件事、位置相邻。整页扫一遍查不出来。
→ 断言要覆盖**每一个视图**。

**3. 删模板元素前必须看引擎有没有无保护直调**
`$('levelsBackBtn').addEventListener(...)` 在元素不存在时会抛 TypeError，
挂掉整段脚本 —— 表现是「点了没反应」而不是控制台报错。
→ 删键的同时要把绑定改空值保护；引擎里凡是「往某个按钮旁塞链接」的分支，键删了就是死代码，要一并删。

**4. 上游 skill 是引擎的真源，改动要能说清是「回归上游」还是「站点自定义」**
本轮引擎的续学栈、Play again 起点、退出语义都是**对齐上游同名实现**；
只有退出弹层改空值保护、删「Hub」旁挂分支这两处是站点层改动。
→ 引擎摘要每次都要重算并写进 `tools/game-baseline.json` 的 `history`，写清每条的原因。

**5. 落点按「页内层级」算，不按「页面上级」算**
Leave 后停在**章节列表**（带 `Resume`），再按一次圆键才离开这一页到学科页。
弹层文案「进度会保存，之后可以继续」就是落点的线索 —— 它对应的是章节列表上带 Resume 的那一章。

**6. 判据不能依赖「页面还活着」**
缺陷注入让页面崩掉时，`waitForSelector` 抛异常把脚本中断，**断言根本没机会运行** ——
看起来像判据无效，其实是判据没被执行。
→ 等待要 `.catch(() => {})`，让判据在页面坏掉时也能报出来。

**7. 缺陷注入打空 ≠ 判据无效，两者要分别验**
给一个已经不接受的参数传值（`openExitDialog(after)` 传回调，而引擎已恢复成不接受回调的形态），
改动毫无作用，缺陷注入却报「检查没抓住」。
→ 注入前确认**被改的那行代码仍在且真的会改变行为**；
  注入后确认**目标断言报 FAIL**，而不是只看到脚本整体 FAIL。

**8. `git checkout <file>` 会连未提交的正式改动一起还原**
用它撤一次临时注入时，把同文件里已写好的引擎修复也撤了。
→ 撤临时改动用**文件内备份**，不用 `git checkout`；撤完**必须重算 sha256 与基线比对**。

**9. 路径行是站点层加的，不是游戏资产带的**
上游 skill 模板的欢迎视图里只有标题与一行学科名占位，根本没有面包屑节点。
站点壳只渲染一次 `flashcards.html`，题库以 JSON 进来 —— **新题库不可能自带路径行**。

### 版本与回滚

| 项 | 值 |
|---|---|
| 提交 | `9306eaa`（V2.2）→ `59c8820`（两次验收追加）→ `dcca812`（main 合并） |
| 标签 | `v1.4.0` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.3.0` |

---

---

## 附录 · iter-2026-12-14-01（V2.3）改动速查

> 主题：界面自己把话说清楚，辅助说明文字一律撤掉。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `assets/js/site.js` | 学科卡、概览学科行、章节行由 `<article>` 改 `<a>`，整块成为入口；删掉三处独立箭头按钮；学科卡不再渲染描述学科特征的句子；共享图标集里删掉 `arrow` |
| `assets/js/review.js` | 删掉 `arrow()` 辅助函数与两处调用：复习中心的章节行与词条行不再带行尾装饰箭头 |
| `assets/css/shell.css` | 删掉 `.icon-cta` / `.tile-arrow` / `.cta-icon` 三组规则；行与卡改链接后补 `color`/`text-decoration`/`focus-visible` 焦点样式 |
| `assets/css/review.css` | 删掉 `.row-arrow` 规则（已成死代码） |
| `site/ap`、`site/ad` | 两站产物随本轮改动重新构建并入库 |
| `tools/verify_browser.js` | 旧的 `.tile-card a.icon-cta` 等选择器改为整卡点击；新增 6 项「无描述、无箭头、整卡是链接」断言 |
| `tools/verify_file_mode.js` | 同上，选择器改为整卡点击 |
| `tools/verify_v23_ui.js` | 新增：本轮专项正向断言（32 项，两站各 16 项） |
| `tools/verify_v23_negatives.py` | 新增：5 组缺陷注入反向验证 |
| `docs/CONTEXT.md` | §2 新增第 13 条（界面规则）；§7 补两条校验命令 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **学科卡只留名字和数字** | 之前「Science / Animal behaviour, ecology and classification. / 1 section · 39 cards · 0 cleared」；现在「Science / 1 section · 39 cards · 0 cleared」 |
| **整卡就是入口** | 之前要点卡片右上角那个小圆箭头；现在点卡片的任何位置都进学科页（含数字那一行） |
| **章节行、概览学科行、复习行同样处理** | 之前各有各的箭头；现在都是整行可点，行内不再有箭头 |
| **焦点可见** | 整块可点后补 `:focus-visible` 外框，键盘用户能看见自己在哪一行 |

### 值得注意的地方

**1. 共享图标集里删一个图标，等于删掉另一个页面的一行**
`ICONS.arrow` 是 `site.js` 与 `review.js` 共用的。上一步把「学科入口不要箭头」做成了「删掉这个图标」，
结果复习中心的每一行都会渲染出字面量 `undefined`（`innerHTML = undefined`）。
→ **共享资源里的删除，要先 grep 谁在消费它。**

**2. 「入口是整块」这条规则，一个页面漏改就是不一致**
学科卡改了，章节行没改，于是同一个站里两套入口方式。
→ 本轮把概览学科行、学科页章节行、复习中心行一起改掉，并用一条断言覆盖全站：
  四个页面都不许再出现 `.icon-cta` / `.cta-icon` / `.tile-arrow` / `.row-arrow`。

**3. 断言要证明「点哪儿都能进」，不能只证明「点了会跳」**
只点卡片标题，点的是文字；真正的风险是数字那一行不在链接里。
→ 判据点的是 `.card-meta` 的左上角（离标题最远的那个角），能跳才算整卡是入口。

**4. `innerText` 会把 flex 子项拆成多行**
卡片明明显示一行「1 section · 39 cards · 0 cleared」，`innerText` 却读成四行 ——
flex 项是块级盒，`innerText` 按块级盒断行。
→ 断言别用「`innerText` 有几行」，改用「`h3` 的文字 + 各个数字 span 的文字 == 全文」。
  这是判据自身的 bug，不是产品的 bug。

**5. 描述句还在数据里，只是不再上屏**
`content/sites/*.json` 的 `description` 字段保留（内容记录），但界面不再渲染它。
→ 判据直接拿数据里的那句去卡面上找，比「有没有 `<p>`」更硬。

### 本轮未做（有意排除）

- **学科页章节行右侧留白**：去掉箭头后那一行的右半边是空的。
  没有顺手把「39 cards · 2 chapters」挪到右边 —— 那是版式调整，不是这一轮要的。
- **闪卡页的「Choose a state after you reveal the term.」提示**：游戏层的操作提示，不属于
  「入口旁边的辅助说明」，留着。
- **`<meta name="description">`**：给搜索用的，不是界面上的文字。

### 版本与回滚

| 项 | 值 |
|---|---|
| 提交 | `f79d209`（特性分支）→ `1cb153d`（main 合并） |
| 标签 | `v1.5.0` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.4.0` |

---

## 附录 · iter-2026-12-14-02（V2.4）改动速查

> 主题：把 CNAP 做好的 Social Science 闪卡接进 AP 站，一个学科一个学科地接。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `content/modules/ap-social-science-section2.json` | 新增：Social Science Section 2（63 卡 / 3 章），从 CNAP 成品逐卡转来 |
| `content/modules/ap-social-science-section3.json` | 新增：Social Science Section 3（77 卡 / 3 章），同上 |
| `content/sites/ap.json` | Social Science 学科下登记 Section 2 与 Section 3 |
| `tools/import_cnap.py` | 新增：成品 HTML → 站内模块。认得两种数据形状，校验词条，写 4 个顶层字段 |
| `tools/register_module.py` | 新增：把模块登记进导航，登记格式始终一致 |
| `tools/verify_cnap_sources.py` | 新增：站内模块与成品逐卡核对 |
| `tools/verify_v24_modules.js` | 新增：本轮专项正向断言（30 项） |
| `tools/verify_v24_negatives.py` | 新增：本轮专项反向验证（7 组缺陷注入） |
| `tools/verify_content.py` | **补上章节切分比对**（原来只比卡数与存档 key）；基线改用 `docs/baseline/`；牌组清单扩到 5 个 |
| `tools/verify_browser.js` | 滚动位置判据改为按「点击瞬间」的偏移比对；新增一条「写入的偏移与点击瞬间一致」 |
| `tools/shots.js` | 增加 Social Science 学科页截图 |
| `docs/baseline/content/{ap,ad}/*.json` | 新增：上一次验收通过的内容，作为逐卡比对的依据 |
| `docs/baseline/cnap-sources.json` | 新增：每个模块来自哪份成品的登记表 |
| `docs/baseline/README.md` | 新增：基线的用途与更新时机 |
| `docs/CONTEXT.md` | §2 新增第 14 条（CNAP 接入规则）、§7 校验命令、§10 与 §12 同步 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **Social Science 从 1 个章节变成 3 个** | 之前学科页只有 Section 1；现在 Section 1 / 2 / 3 三行 |
| **可学词条从 84 张变成 224 张** | Courses 页 Social Science 卡片由「1 section · 84 cards」变成「3 sections · 224 cards」 |
| **接入流程可复用** | 下一份成品只要一条导入命令 + 一条登记命令，不用再手写 JSON |

### 值得注意的地方

**1. Section 1 与站内已有模块逐卡一致（84/84），所以站内那份一个字没动**
成品与站内模块逐卡比对 84/84 全等 → **存档 key、章节切分、词条全部保持原样**，
学生在这一章的进度不受任何影响。这是本轮最重要的一条结论。

**2. 成品的存档 key 不能直接用**
Section 2 的成品用 `fx_fc_v1:cnap-social-science-section2b`，站内规矩是
`fx_fc_v1:<模块 id>`（`ap-social-science-section2`）。站内没有 CNAP 这个概念，
标题里也不留这个前缀 —— 接站时一律换成站内命名。
成品是别的 origin 上的独立产品，进度本来就不互通，改 key 没有损失。

**3. 章节切分是契约的一部分，原样保留**
成品按 20–30 张/章切好了，站内不重排。引擎启动时会把章节名改写成
`chapter1`、`chapter2`…，那个名字就是存档键 —— 改切分等于让学生进度失联。
→ `verify_content.py` 原来只比卡数与存档 key，**章节数没比**。
本轮补上「每章张数」的比对（把两章并成一章，原来查不出来）。

**4. 没有来源登记表，「改卡改名」就能绕过检查**
第一版 `verify_cnap_sources.py` 的判据是「在归档里找一份逐卡一致的成品」，
找不到就 FAIL。这有个洞：把一张卡的词改掉，就再也找不到一致的成品了，
于是变成「没有对应」而不是「对不上」。
→ 改成**先登记来源**（`docs/baseline/cnap-sources.json`），再按登记逐卡核对；
  没有登记的模块只作提示，不算失败。

**5. 判据自身是 bug（第二次撞上）**
`verify_browser.js` 的滚动恢复判据，拿「滚到底的偏移」去比「回来后的偏移」。
上一轮把点击目标从小圆箭头换成整行之后，Playwright 会先把整行滚进视口再点，
于是点击瞬间的偏移已经不是滚到底那个数了。
探针量到的实际时序：滚到底 279 → 滚进视口 101 → **站点存 101** → 回来 101，
存取完全一致，是判据比错了对象。
→ 判据改成按「点击瞬间」的偏移比对，并补一条「写入的值与点击瞬间一致」。

**6. 反向验证第一次跑，5 组没被抓住 —— 两组是判据的洞，三组是脚本自己的错**
- 章节合并没被抓住 → 判据缺章节比对（已补）
- 「改名后与成品对不上」其实 FAIL 了，是我写的期望串与实际文案不一致
- 三组浏览器判据全部通过 → **脚本跑浏览器判据前没重新构建**，读的是上一次的产物
- 「重复词」那一组注入写错了：把 A 牌组的词抄进 B 牌组，**跨牌组重名是合法的**
  （复习主键含学科与章节）→ build 放行是对的，改成同一牌组内重复才抓得住

**7. 反向验证脚本读的是构建产物，判据却读源码 —— 两者必须一致**
浏览器判据看的是 `site/` 里的产物，内容判据看的是 `content/`。
注入改的是源码。所以**跑浏览器判据前必须重建**，否则改了什么它都不知道。

### 本轮未做（有意排除）

- **AD 站未动**（用户明确要求本轮只做 CNAP）。AD 的归档成品已扫到，
  10 份待接入，留到下一轮。
- **站内 `content/sites/*.json` 里学科的 `description` 字段**：V2.3 起界面不再渲染它，
  字段留着无害，本轮不动。
- **学科页章节行右侧的留白**：去掉箭头后那半边是空的，属版式调整，未顺手改。

### 版本与回滚

| 项 | 值 |
|---|---|
| 分支 | `feature/iter-2026-12-14-02` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.5.0` |

---

## 附录 · iter-2026-12-14-03（V2.5）改动速查

> 主题：把 CNAP 做好的 Science 两章接进 AP 站。上一轮的 Social Science 已上线。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `content/modules/ap-science-section2.json` | 新增：Science Section 2（79 卡 / 3 章），从 CNAP 成品逐卡转来 |
| `content/sites/ap.json` | Science 学科下登记 Section 2 |
| `docs/baseline/content/ap/ap-science-section2.json` | 新增：新牌组的内容基线快照 |
| `docs/baseline/cnap-sources.json` | 补上 Science Section 2 的来源登记 |
| `tools/verify_content.py` | 牌组清单扩到 6 个（新增 `ap-science-section2`） |
| `tools/verify_v25_modules.js` | 新增：本轮专项正向断言（24 项） |
| `tools/verify_v25_negatives.py` | 新增：本轮专项反向验证（11 组缺陷注入） |
| `tools/verify_browser.js` | 复习中心的「切换学科」判据改按 `data-subject` 精确选择 |
| `tools/shots.js` | 增加 Science Section 2 闪卡页截图 |
| `docs/CONTEXT.md` | §2 新增第 15 条（已在站上的牌组一个字不动）、§7 校验命令 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **Science 从 1 个章节变成 2 个** | 之前学科页只有 Section 1；现在 Section 1 / 2 两行 |
| **可学词条从 39 张变成 118 张** | Courses 页 Science 卡片由「1 section · 39 cards」变成「2 sections · 118 cards」 |

### 值得注意的地方

**1. Science Section 1 与站内已有模块逐卡一致（39/39），站内那份一个字没动**
和上一轮的 Social Science Section 1 一样。存档 key `fx_fc_v1:ap-science-section1`
与章节切分 [20, 19] 原样保留，学生在这一章的进度不受任何影响。

**2. 成品的存档 key 是 `ap-science-section2b`，站内换成 `ap-science-section2`**
成品是别的 origin 上的独立产品，进度本来就不互通，改 key 没有损失。
站内规矩是 `fx_fc_v1:<模块 id>`，与模块 id 一一对应。

**3. 判据自身有 bug（第三次撞上）：`hasText` 会匹配到另一个学科**
复习中心有一句判据是「点另一个学科的 Tab」，用 `hasText: 'Science'` 定位。
站内只有 Science 一个学科时它是对的；接入 Social Science 之后它同时匹配
"Science" 与 "Social Science" 两个 Tab，Playwright 直接抛 strict mode violation，
整个脚本中断。**这说明判据在内容变多之后会失效 —— 一个只在前两轮成立的判据，
在第三轮就会崩。**
→ 改成按 `data-subject` 属性精确选择；同时把「另一个学科」的定义从
  「第二副牌组的学科」改成「除当前学科之外的第一个学科」——
  因为现在第二副牌组与第一副同属 Science，点它不会切走。

**4. 反向验证脚本自己撞到了 IndexError**
「把两章并成一章」这个注入写死了 `levels[2]`，而 Science Section 1 只有两章。
→ 注入改成「前两章合并，其余章保留」，对任意章数都成立。

### 本轮未做（有意排除）

- **AD 站未动**（用户明确要求本轮只做 CNAP）。归档里 10 份 CNAD 成品已扫到，留到下轮。
- **`ad-art-history-section1`（5 卡）与归档里的「CNAD Art Sections 1-2」（86 卡 / 3 章）不是同一份**：
  换掉就动了已有学生的存档，等用户拍板。

### 版本与回滚

| 项 | 值 |
|---|---|
| 分支 | `feature/iter-2026-12-14-03` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.5.1` |

---

## 附录 · iter-2026-12-14-03 总结与上线记录（V2.5）

### 一句话

**把做好的 CNAP Science 两章接进 AP 站；已经在站上的那一章一个字没动。**

### 做了什么

| 项 | 之前 | 之后 |
|---|---|---|
| Science 学科章节数 | 1（Section 1） | 2（Section 1 / Section 2） |
| Science 可学词条 | 39 | 118 |
| Courses 页 Science 卡片 | `1 section · 39 cards` | `2 sections · 118 cards` |
| 站内模块总数 | 5（AP 4 + AD 1） | 6（AP 5 + AD 1） |
| 逐卡对账覆盖 | 268 卡 | 347 卡 |

**Section 1（39 卡 / 2 章）** —— 与站内已有模块**逐卡一致（39/39）**，
存档 key `fx_fc_v1:ap-science-section1` 与章节切分 [20, 19] 原样保留，
**站内文件零改动**，学生在这一章的进度不受影响。

**Section 2（79 卡 / 3 章）** —— 新增牌组。卡片逐字从成品搬过来，顺序不动；
成品的样式、脚本、提示语一律不带进站。存档 key 从成品的
`ap-science-section2b` 换成站内命名 `fx_fc_v1:ap-science-section2`
（成品是别的 origin 上的独立产品，进度本来就不互通）。

### 三个判断

1. **已在站上的牌组，接成品时一个字都不动。**
   先逐卡比对，完全一致就跳过；不一致则停下报告，不自动覆盖。
   这条已写进 `docs/CONTEXT.md` §2 第 15 条。

2. **成品的存档 key 不能直接用。**
   站内规矩是 `fx_fc_v1:<模块 id>`，与模块 id 一一对应。

3. **章节切分照成品原样保留。**
   引擎启动时把章节名改写成 `chapter1`、`chapter2`…，那个名字就是存档键，
   重排等于让学生进度失联。

### 修掉的一个真问题（判据自身）

复习中心有一句判据是「点另一个学科的 Tab」，用 `hasText: 'Science'` 定位。
站内只有 Science 一个学科时它是对的；**接入 Social Science 之后它同时匹配
"Science" 与 "Social Science" 两个 Tab**，Playwright 抛 strict mode violation，
整个脚本中断（不是 FAIL，是崩）。

→ 改按 `data-subject` 属性精确定位；同时把「另一个学科」的定义从
「第二副牌组的学科」改成「除当前学科之外的第一个学科」——
因为现在第二副牌组与第一副同属 Science，点它不会切走。

**教训：只在内容变少时成立的判据，内容变多就会崩。**
写判据要用稳定的标识（属性 / id / key），不要用会跟别人撞的显示文字。

### 校验

| 项目 | 结果 |
|---|---|
| `tools/verify_v25_modules.js`（新增） | 24 项全绿 |
| `tools/verify_v25_negatives.py`（新增） | **11 组缺陷注入全部被抓住**（3 组专门盯已在站上的那一章） |
| 既有套件 | browser 232 / file-mode 23 / flashcard-back / overview-progress / v22 / v23 / v24 全绿 |
| 静态 | build / content（347 卡逐条对账）/ baseline / css-vars / cnap-sources 全绿，文案 12 项 PASS |
| 预览站线上验收 | 两站各 14 项全绿 |
| 试玩 | S1 / S2 在站内引擎里可玩，最长释义 258 字符不溢出，无 console 错误 |

### 本轮未做（有意排除）

- **AD 站未动**（用户明确要求本轮只做 CNAP）。归档里 10 份 CNAD 成品已扫到，留到下轮。
- **`ad-art-history-section1`（5 卡）与归档里的「CNAD Art Sections 1-2」（86 卡 / 3 章）
  不是同一份**：换掉就动了已有学生的存档，等用户拍板。

### 上线记录（已完成）

| 项 | 值 |
|---|---|
| 特性分支提交 | `88922e1` |
| 合并提交 | `8ee7805`（`--no-ff` 合入 main） |
| 标签 | `v1.5.2` |
| GitHub 远端 main | `8ee7805` —— 与本地一致，`git status -sb` 无 ahead/behind |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | AP 站含 `ap-science-section1` 与 `ap-science-section2`；AD 站不含任何 AP 牌组 |
| 线上验收 | `verify_deployed.js` 两站各 14 项全绿 |
| 回滚 | `git revert <sha>` 或 `git checkout v1.5.1` |

CF Pages 从 main 自动发布（构建命令留空，直接发已入库的 `site/` 成品）。

### 下一轮

- 接 CNAP 剩下的两份成品：FineArts S1-3（71 卡 / 3 章）、Literature S1-3（61 卡 / 3 章）
- 然后转 CNAD（10 份成品），其中 Art History 那份要先跟用户确认换不换

---

## 附录 · iter-2026-12-15-01（V2.6）改动速查

> 主题：把 CNAP 做好的 FineArts 与 Literature 两份「Sections 1-3 合体」成品接进 AP 站。
> 上一轮的 Science 已上线。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `content/modules/ap-fine-arts-sections1-3.json` | 新增：Fine Arts Sections 1-3（71 卡 / 3 章），从 CNAP 成品逐卡转来 |
| `content/modules/ap-literature-sections1-3.json` | 新增：Literature Sections 1-3（61 卡 / 3 章），同上 |
| `content/sites/ap.json` | Fine Arts、Literature 两个学科各登记一行「Sections 1-3」 |
| `docs/baseline/content/ap/ap-*.json` | 新增：两份新牌组的内容基线快照 |
| `docs/baseline/cnap-sources.json` | 补上两份成品的来源登记 |
| `tools/build.py` | 新增 `course_section_count()`：从行标题读出它覆盖几个 course section，并在构建时拒绝读不出的标题；产物每行多带 `courseSections` |
| `assets/js/site.js` | 新增 `courseSections(subject)`：Courses 卡与 Overview 行改按 course section 求和，不再按导航行数 |
| `tools/import_cnap.py` | `--label` 改为「牌组覆盖哪些 course section」；文档补充合体成品的接法 |
| `tools/register_module.py` | 新增 `--create-subject/--subject-title/--subject-description`：一条命令建学科并登记 |
| `tools/verify_content.py` | 牌组清单扩到 7 个；新增 section 计数口径校验 |
| `tools/verify_v26_modules.js` | 新增：本轮专项正向断言（37 项） |
| `tools/verify_v26_negatives.py` | 新增：本轮专项反向验证（12 组缺陷注入） |
| `tools/shots.js` | 增加两学科页与两副牌组的截图 |
| `docs/CONTEXT.md` | §2 新增第 16 条（合体成品只给一个入口）、§7 校验命令 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **AP 站从 5 个牌组变成 7 个** | Fine Arts 与 Literature 各以一副牌组入场，学科页各一行 |
| **可学词条从 347 张变成 479 张** | Fine Arts 71 张 + Literature 61 张 |
| **Courses 卡不再自相矛盾** | Fine Arts 由「1 section · 71 cards」改成「3 sections · 71 cards」，与学科页那行「Sections 1-3」对上 |

### 值得注意的地方

**1. 「section」在站内有两个含义，这一轮它们第一次背离**
导航行（一个牌组入口、一份存档）与 course Section（课程的大节）
在旧数据里恰好 1:1：Science 两行 ↔ Sections 1-2，Social Science 三行 ↔ Sections 1-3。
所以 `subject.sections.length` 数出来的「section 数」一直是对的。
**这两份成品打破了 1:1** —— 一个入口装着三个 course section，
Courses 页于是数出「1 section」，学科页那行却写着「Sections 1-3」：
同一件事，两种说法。

**2. 定案：数字从行标题读出来，不再从行数数出来**
行标题本来就是站内对「这门课覆盖哪几个 course section」的说法，
所以「Sections 1-3」= 3、「Section 1」= 1。
推导放在 `tools/build.py` 的 `course_section_count()`，
站点层只做求和 —— **数字与标题成了同一件事读两遍，不可能互相矛盾**。
构建时还会拒绝说不出几个 course section 的行标题（没有数字可显示就别发布）。

**3. 试过「把牌组内部拆成 3 个 section」，不采用**
数据上更「真」：模块内部 3 个 section，每 section 1 章。
但引擎在 `GAME.sections.length > 1` 时会显示分组标题，于是每组只有一个按钮，
还多一行「SECTION 1 / chapter1」的重复说明 —— 既违反 V2.3「不写多余解释文字」，
又把一行三个按钮的版式拉散成三行单按钮。截图看过，放弃。
**存档键不受影响**（两种结构下都是 `chapter1..3`），但界面明显更差。

**4. 引擎的 `migrateLegacyIds` 对新牌组无影响**
它按 `sectionNum.全局序号` 推算旧键，合体拆开会算成 `1.1 / 2.2 / 3.3`。
这两副牌组是新的，从来没有旧格式存档，推出来的键查无此档，不发生迁移。
（已在站上的四副牌组一个字没动，它们的存档键仍与此前完全一致。）

**5. 反向验证跟着长了一组**
原来「Fine Arts 那行被改名」是靠页面断言抓住的；
现在改名有两种情况，各要一组注入：
改名成仍然能读出数量的另一个标题（页面抓住），
以及改成一个根本不说有几个 section 的标题（构建直接拒绝）。
**判据会随设计变严而变细，不能只补一半。**

### 本轮未做（有意排除）

- **AD 站未动**（用户明确要求本轮只做 CNAP）。归档里 10 份 CNAD 成品已扫到，留到下轮。
- **`ad-art-history-section1`（5 卡）与归档里的「CNAD Art Sections 1-2」（86 卡 / 3 章）不是同一份**：
  换掉就动了已有学生的存档，仍等用户拍板。

### 版本与回滚

| 项 | 值 |
|---|---|
| 分支 | `feature/iter-2026-12-15-01` |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 回滚 | `git revert <sha>` 或 `git checkout v1.5.2` |

---

## 附录 · iter-2026-12-15-01 总结与上线记录（V2.6）

### 一句话

CNAP 的 Fine Arts 与 Literature 两份「Sections 1-3 合体」成品接进 AP 站：
**一个入口、一副牌组、三章进度**，站内那个自相矛盾的「1 section」也一并修好。

### 做了什么

| 变化 | 前后对比 |
|---|---|
| AP 站的牌组 | 5 副 → 7 副（加 Fine Arts S1-3、Literature S1-3） |
| 可学词条 | 347 张 → 479 张 |
| 入口 | 每个新学科**一行**「Sections 1-3」，点进去是那一副牌组 |
| 进度 | 三章各自记完成度（引擎的 `chapter1..3`，与其它学科同一套） |
| Courses 卡 | Fine Arts / Literature 由「1 section」改成「3 sections」 |

### 三个判断

**1. 「section」在站内有两个含义，这一轮它们第一次背离**
导航行（一个牌组入口、一份存档）与 course Section（课程的大节）
在旧数据里恰好 1:1，所以 `subject.sections.length` 数出来的「section 数」一直是对的。
这两份成品打破了 1:1 —— 一个入口装着三个 course section，
Courses 页数出「1 section」，学科页那行却写着「Sections 1-3」：同一件事，两种说法。

**2. 数字从行标题读出来，不再从行数数出来**
行标题本来就是站内对「这门课覆盖哪几个 course section」的说法，
所以 `Sections 1-3` → 3、`Section 1` → 1。
推导放在构建层 `course_section_count()`，站点层只做求和 ——
**数字与标题成了同一件事读两遍，不可能互相矛盾**。
构建时还会拒绝说不出几个 course section 的行标题（没有数字可显示就别发布）。

**3. 试过「把牌组内部拆成 3 个 section」，不采用**
数据上更「真」，但引擎在 `GAME.sections.length > 1` 时会显示分组标题，
于是每组只有一个按钮，还多一行「SECTION 1 / chapter1」的重复说明 ——
既违反 V2.3「不写多余解释文字」，又把一行三个按钮的版式拉散成三行单按钮。
截图看过，放弃。**存档键不受影响**（两种结构下都是 `chapter1..3`）。

### 修掉的一个真问题（判据自身）

反向验证里「Fine Arts 那行被改名」这一组突然不成立了：
改成 `All Sections` 之后**构建阶段就拒绝了**（标题读不出几个 course section），
而这一组期望的是页面断言给出行名不符。
→ 拆成两组注入：改名成仍能读出数量的另一个标题（页面抓住），
以及改成一个根本不说有几个 section 的标题（构建直接拒绝）。
**判据会随设计变严而变细，不能只补一半。**

### 校验

| 项目 | 结果 |
|---|---|
| `tools/verify_v26_modules.js`（新增） | 37 项全绿 |
| `tools/verify_v26_negatives.py`（新增） | **12 组缺陷注入全部被抓住** |
| 既有套件 | browser 232 / file-mode 23 / flashcard-back / overview-progress / v22 / v23 / v24 / v25 全绿 |
| 静态 | build / content（**479 卡**逐条对账）/ baseline / css-vars / cnap-sources 全绿，文案 P0/P1 本轮文件零命中 |
| 预览站 | 两站各 14 项全绿 + 两个新学科专项 11 项全绿 |
| 试玩 | 两副牌组在站内引擎里可玩，长释义不溢出，无 console 错误 |

### 本轮未做（有意排除）

- **AD 站内容未动**（用户明确要求本轮只做 CNAP）。归档里 10 份 CNAD 成品已扫到，留到下轮。
- **`ad-art-history-section1`（5 卡）与归档里的「CNAD Art Sections 1-2」（86 卡 / 3 章）不是同一份**：
  换掉就动了已有学生的存档，仍等用户拍板。

### 上线记录（已完成）

| 项 | 值 |
|---|---|
| 特性分支提交 | `19533eb` |
| 合并提交 | `1d7882b`（`--no-ff` 合入 main） |
| 标签 | `v1.5.3` |
| GitHub 远端 main | `1d7882b` —— 与本地一致，`git status -sb` 无 ahead/behind |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | AP 站 7 个牌组（含 `ap-fine-arts-sections1-3`、`ap-literature-sections1-3`）；AD 站不含任何 AP 牌组，页面无 AP 学科字样 |
| 线上验收 | `verify_deployed.js` 两站各 14 项全绿 |
| 回滚 | `git revert 1d7882b` 或 `git checkout v1.5.2` |

CF Pages 从 main 自动发布 Production（构建命令留空，直接发已入库的 `site/` 成品）。

### 下一轮

- CNAP 侧已接完（Science / Social Science / Fine Arts / Literature 四个学科，7 副牌组）
- 转 CNAD（10 份成品），其中 Art History 那份要先跟用户确认换不换

## 附录 · iter-2026-12-15-02（V2.7）改动速查

> 主题：把 CNAP Social Science **Section 4** 的词库接进 AP 站。
> 与前几轮不同：这次**没有成品 HTML**，交付的是一份 txt 词库，
> 因此新开了一条接入路径。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `docs/sources/ap-social-science-section4.txt` | 新增：源词库，逐字保留用户原文（含其中一处释义跨行） |
| `content/modules/ap-social-science-section4.json` | 新增：Section 4 牌组，67 卡 / 4 章（16/17/21/13） |
| `content/sites/ap.json` | Social Science 学科下登记「Section 4」一行 |
| `docs/baseline/content/ap/ap-social-science-section4.json` | 新增：该牌组的内容基线快照 |
| `docs/baseline/txt-sources.json` | 新增：txt 牌组的来源登记（源文件 + 章节切分） |
| `tools/import_txt.py` | 新增：txt → 站内模块（认「Term: definition」，只做三项排版清理） |
| `tools/verify_txt_sources.py` | 新增：站内模块 vs 源 txt 逐卡核对，源文件缺失 = FAIL |
| `tools/verify_txt_negatives.py` | 新增：txt 来源反向验证（6 组缺陷注入） |
| `tools/verify_v27_modules.js` | 新增：本轮专项正向断言（19 项） |
| `tools/verify_v27_negatives.py` | 新增：本轮专项反向验证（10 组缺陷注入） |
| `tools/verify_content.py` | 牌组清单扩到 8 个（含 Section 4） |
| `tools/verify_v24_modules.js` | 判据从「正好三个 section」改成「这三个在，且对」 |
| `tools/verify_v24_negatives.py` | 补 3 组注入（删行、改名、错链），验证改后的判据仍能抓住 |
| `assets/js/site.js` | 章节行加 `data-section`：行按 id 识别，不靠显示文字 |
| `tools/shots.js` | 增加 Section 4 闪卡页截图 |
| `docs/CONTEXT.md` | §2 新增第 17 条（txt 接入路径）、§7 校验命令、§10 接入步骤、§12 文件清单 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **AP 站从 7 个牌组变成 8 个** | Social Science 多一行「Section 4」 |
| **可学词条从 479 张变成 546 张** | Section 4 的 67 张（AP 站 541 张，AD 站 5 张不变） |
| **Social Science 变成 4 段** | Courses 卡由「3 sections · 224 cards」改为「4 sections · 291 cards」 |

### 值得注意的地方

**1. 没有成品时，词库可以直接进站**
上一轮的规则是「成品进站 = 一次重塑，站内设计说了算」。
这一轮没有成品，交付的是一份 txt 词库，于是新开了 `tools/import_txt.py`：
源文件逐字存进 `docs/sources/`，站内模块是它的重塑。

**只做三项排版清理，一字不改**：
① 释义跨行时接回一行；② 去掉释义开头遗留的分隔破折号；③ 释义首字母大写、句末补句号。
67 条里动了 5 条（Voluntary / Forced / Reluctant migration、Onward migration、
Internally displaced person），其余 62 条一字未动。

**2. 章节切分是决定，所以必须写下来**
txt 没有章节结构，切分由 `--chapter-sizes` 指定，并记进 `docs/baseline/txt-sources.json`。
**章节数是存档契约的一部分** —— 引擎按 `chapter1..N` 记进度，
改了切分就等于改了存档地址。校验脚本据此复核。

**3. 来源不登记，「把卡改名」就能绕过检查**
这是 CNAP 路径在 V2.4 踩过的坑（见 `docs/CONTEXT.md` §2 第 14 条）。
txt 路径同样要有来源登记，所以有了 `txt-sources.json` 与 `verify_txt_sources.py`：
源文件缺失时报 FAIL，不是「找不到对应」。

**4. V2.4 的判据被本轮撞破了 —— 第三次同类坑**
`verify_v24_modules.js` 原本断言「学科页正好三个 section」。
本轮加了第四个，它就 FAIL 了 5 项。

但它打印出来的 `4 sections` / `291 cards` **恰恰是正确的新值** ——
站点层是现算的（`courseSections(subject)` 求和），从没写死过数字。
过时的只是判据。

这与 V2.5 撞到的「只在内容变少时成立的判据，内容变多就崩」是同一类坑，
已在 `docs/CONTEXT.md` §8 记为第 19 条。

改法：判据不再数行数，而是说「这几个 section 在，且标题与链接都对」。
**但只改这一句是不够的** —— 反向验证立刻抓出：
把 Section 2 改名成「Part Two」，新判据没抓住
（它只在找 `rows.indexOf('Section 2')`，标题变了反而查不到）。

→ 于是给章节行加了 `data-section` 属性：行按 id 识别，不靠显示文字。
→ 判据改成逐行核对「id → 标题 / 链接」的对应关系。

这正是 V2.5 那条教训的完整版：**写判据要用稳定的标识，不要用会跟别人撞的显示文字。**

**5. 反向验证里「构建先拦下」也算抓住**
「Section 2 改名」这个注入，构建阶段就报
`row title does not say how many course sections it covers`，
浏览器检查根本没机会跑。判定脚本的期望串原来只写了浏览器那条消息，
于是报成「没抓住」—— 其实是判据自身写窄了。
改成「任一环节报出预期消息即算抓住」。

### 校验

| 类别 | 结果 |
|---|---|
| 正向 | `verify_v27_modules.js` 19 项全绿；`verify_txt_sources.py` 67 卡逐卡一致 |
| 反向 | `verify_v27_negatives.py` 10 组全抓；`verify_txt_negatives.py` 6 组全抓；`verify_v24_negatives.py` 10 组全抓 |
| 静态 | build / content（**546 卡**逐卡对账）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22 / v23 / v24 / v25 / v26 / v27 / flashcard-back / overview-progress 全绿 |
| 文案 | 12 项检查，本轮文件零命中（5 项 FAIL 为 `docs/archive/` 历史遗留，main 上完全相同） |
| 溢出 | 67 张卡在桌面/平板/手机三档用引擎同一套几何口径实测，**零溢出**（最长一条 221 字符，桌面 129px < 可用 202px） |

### 本轮未做（有意排除）

- **CNAD 侧未动**：归档里还有 10 份 CNAD 成品（Economics / Art / Music / Science / Social Science / Literature），
  其中 Art History 那份（86 卡）与站内现有的 5 卡不是同一份，换不换仍等用户拍板。
- **站内 Section 4 的 8 个同名词一字未动**：
  Net / Voluntary / Forced / International / Internal migration、Chain migration、Push / Pull factor
  —— 这些词在 Section 3 已有，定义措辞不同但语义不冲突。
  复习主键含 sectionId，跨 section 同名是合法状态（站内已有先例）。
- **引擎（engine.js）与闪卡样式（flashcards.css）未改动**，受 sha256 冻结保护。

## 附录 · iter-2026-12-15-02 总结与上线记录（V2.7）

### 一句话

CNAP Social Science **Section 4** 的词库接进 AP 站 ——
**没有成品 HTML**，所以新开了一条「txt 词库直接进站」的路。

### 做了什么

| 变化 | 前后对比 |
|---|---|
| AP 站的牌组 | 7 副 → 8 副（加 Social Science Section 4） |
| 可学词条 | 479 张 → 546 张（AP 站 541 + AD 站 5） |
| Social Science | 3 段 → 4 段，Courses 卡由「3 sections · 224 cards」改成「4 sections · 291 cards」 |
| 新牌组 | `ap-social-science-section4`，67 卡 / 4 章（16/17/21/13） |
| 存档键 | `fx_fc_v1:ap-social-science-section4`（新命名空间，与其余 7 副不冲突） |

### 三个判断

**1. 没有成品时，词库可以直接进站**
前几轮接的都是 CNAP 做好的成品 HTML，那条路的规则是
「接入 = 一次重塑，卡片逐字不动，站内设计说了算」。
这一轮交付的是一份 txt 词库，没有 `const GAME` 块可读，
于是新开了 `tools/import_txt.py`：源文件逐字存进 `docs/sources/`，
站内模块是它的重塑。

**只做三项排版清理，一字不改**：
① 释义跨行时接回一行（词表会折行，卡片只有一行）；
② 去掉释义开头遗留的分隔破折号；
③ 释义首字母大写、句末补句号 —— 全站卡片都这么读。
67 条里动了 5 条（Voluntary / Forced / Reluctant migration、
Onward migration、Internally displaced person），其余 62 条一字未动。

**2. 章节切分是决定，所以必须写下来**
txt 没有章节结构，切分由 `--chapter-sizes` 指定。
本轮按主题切：基础概念（16）/ 迁移类型（17）/ 理论模型（21）/ 难民与庇护（13）。

切分**写进 `docs/baseline/txt-sources.json`** 并被校验脚本复核 ——
因为**章节数是存档契约的一部分**：引擎按 `chapter1..N` 记进度，
改了切分等于改了存档地址。

**3. 来源不登记，「把卡改名」就能绕过检查**
这是 CNAP 路径在 V2.4 踩过的坑（§2 第 14 条）。
txt 路径同样需要来源登记，所以有了 `txt-sources.json` 与 `verify_txt_sources.py`：
站内模块与源 txt 逐卡核对，**源文件缺失报 FAIL**（不是「找不到对应」）。

### 修掉的两个真问题（判据自身）

**1. V2.4 的判据被本轮撞破 —— 第三次同类坑**
`verify_v24_modules.js` 断言「学科页正好三个 section」，
加了第四个就 FAIL 了 5 项。

但它打印出来的 `4 sections` / `291 cards` **恰恰是正确的新值** ——
站点层是现算的（`courseSections(subject)` 求和 + 各 section 的 cards 求和），
从来没写死过数字。**过时的只是判据。**

改法：判据不再数行数，改成说「这几个 section 在，且标题与链接都对」。

**但只改这一句是不够的** —— 反向验证立刻抓出：
把 Section 2 改名成「Part Two」，新判据**没抓住**
（它只在找 `rows.indexOf('Section 2')`，标题变了反而查不到）。

→ 根治：给章节行加 `data-section` 属性，判据按 id 逐行核对
「id → 标题 / 链接」的对应关系。
→ 这正是 V2.5 那条教训的完整版：**写判据要用稳定的标识，不要用会跟别人撞的显示文字。**

**2. 反向验证里「构建先拦下」也算抓住**
注入「行标题改成读不出数量」时，构建阶段就报
`row title does not say how many course sections it covers`，
浏览器检查根本没机会跑。
判定脚本的期望串原来只写了浏览器那条消息，于是报成「没抓住」——
其实是被抓住了，只是判据写窄了。→ 期望串改成列表，任一环节报出即算。

（另有一处：检查器输出中文而期望串写成英文，6 组注入全报「没抓住」，
而检查器每次都报了 FAIL。→ 写期望串前先看一眼实际输出。）

### 站内 Section 4 的 8 个同名词（一字未动）

Net / Voluntary / Forced / International / Internal migration、
Chain migration、Push / Pull factor —— 这些词站内 Section 3 已有，
定义措辞不同但语义不冲突。复习主键含 sectionId，跨 section 同名是合法状态
（站内已有先例）。**已在站上的牌组一个字都不动**（§2 第 15 条）。

### 校验

| 项目 | 结果 |
|---|---|
| 正向 | `verify_v27_modules.js` 19 项全绿；`verify_txt_sources.py` 67 卡逐卡一致 |
| 反向 | `verify_v27_negatives.py` 10 组、`verify_txt_negatives.py` 6 组、`verify_v24_negatives.py` 10 组 —— **全部抓住**，树比对干净 |
| 静态 | build / content（**546 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22 / v23 / v24 / v25 / v26 / v27 / flashcard-back / overview-progress —— 10 个套件全绿 |
| 文案 | 12 项检查，本轮文件零命中（5 项 FAIL 为 `docs/archive/` 历史遗留，main 上完全相同） |
| 溢出 | 67 张卡在桌面/平板/手机三档，用引擎同一套几何口径实测**零溢出**（最长一条 221 字符，桌面 129px < 可用 202px） |
| 线上 | 两站各 14 项 + Section 4 专项 13 项全绿 |

### 本轮未做（有意排除）

- **CNAD 侧未动**：归档里还有 10 份 CNAD 成品（Economics / Art / Music / Science /
  Social Science / Literature），其中 Art History 那份（86 卡）与站内现有的 5 卡
  不是同一份，换不换仍等用户拍板。
- **站内 Section 3 的 8 个同名词一字未动**（理由见上）。
- **引擎（engine.js）与闪卡样式（flashcards.css）未改动**，受 sha256 冻结保护。

### 上线记录

| 项 | 值 |
|---|---|
| 特性分支 | `feature/iter-2026-12-15-02` |
| 特性分支提交 | `8582d40`（功能）、`a37628b`（线上校验）、`06d7be7`（文档） |
| 合并提交 | `7c635f0`（`--no-ff` 合入 main） |
| 标签 | `v1.5.4`（已推远端） |
| GitHub 远端 main | `7c635f0` —— 与本地一致，`git status -sb` 无 ahead/behind |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | AP 站 **8 个牌组 / 541 卡**（含 `ap-social-science-section4` 67 卡 / 4 章）；AD 站 1 个牌组 / 5 卡，产物不含任何 AP 牌组，页面数据无 Social Science 字样 |
| 线上验收 | `verify_deployed.js` 两站各 14 项 + `verify_deployed_v27.js` 13 项全绿 |
| 回滚 | `git revert 7c635f0` 或 `git checkout v1.5.3` |

**上线五步**（`docs/RESUME-2026-12-15.md` 有同样一份）：

1. `git checkout main && git merge --no-ff feature/iter-2026-12-15-02` → `7c635f0`
2. `git tag -a v1.5.4`
3. `git push origin main` —— **单独一条命令**，不与 commit 写在一起
4. `git ls-remote --heads origin main` 复核 SHA = `7c635f0` = 本地一致
5. CF Pages 从 main 自动发布 Production（构建命令留空，直接发已入库的 `site/` 成品）

### 下一轮

- CNAP 侧已接完（Science / Social Science / Fine Arts / Literature 四个学科，7 副牌组）
- Social Science Section 4 已从 txt 词库接入
- 转 CNAD（10 份成品），其中 Art History 那份要先跟用户确认换不换

## 附录 · iter-2026-12-16-01（V2.8）改动速查

> 主题：把 CNAP Science **Section 3** 的词库接进 AP 站。
> 与 V2.7 同一条路：归档里没有 Science S3 成品，交付的是 txt 词库。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `docs/sources/ap-science-section3.txt` | 新增：源词库，逐字保留用户原文（含其中一处释义跨行） |
| `content/modules/ap-science-section3.json` | 新增：Science Section 3 牌组，60 卡 / 4 章（13/15/19/13） |
| `content/sites/ap.json` | Science 学科下登记「Section 3」一行 |
| `docs/baseline/content/ap/ap-science-section3.json` | 新增：该牌组的内容基线快照 |
| `docs/baseline/txt-sources.json` | 补上第二个 txt 牌组的来源登记（源文件 + 章节切分） |
| `tools/verify_content.py` | 牌组清单扩到 9 个（含 Science Section 3） |
| `tools/verify_v28_modules.js` | 新增：本轮专项正向断言（19 项） |
| `tools/verify_v28_negatives.py` | 新增：本轮专项反向验证（10 组缺陷注入） |
| `tools/verify_v25_modules.js` | 判据从「正好两个 section」改成「这两个在，且对」 |
| `tools/verify_v25_negatives.py` | 补 3 组注入（删行、改名、错链）；期望串支持列表 |
| `tools/shots.js` | 增加 Science Section 3 闪卡页截图 |
| `docs/CONTEXT.md` | §4 契约表补 Science S3、§7 校验命令、§8 第 22-23 条 |
| `docs/RESUME-2026-12-15.md` | 追加 V2.8 状态 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **AP 站从 8 个牌组变成 9 个** | Science 多一行「Section 3」 |
| **可学词条从 546 张变成 606 张** | Section 3 的 60 张（AP 站 601 张，AD 站 5 张不变） |
| **Science 变成 3 段** | Courses 卡由「2 sections · 118 cards」改为「3 sections · 178 cards」 |

### 值得注意的地方

**1. 只做三项排版清理，一字不改**
与 V2.7 同一套规则：① 释义跨行时接回一行 ② 去掉开头遗留的破折号
③ 释义首字母大写、句末补句号。
60 条里动了 **4 条**（Diet、Ecological niche、Symbiosis、Social monogamy），
其余 56 条一字未动。

**2. 章节切分按主题落点**
13/15/19/13，落点语义连贯：
- 1.1（13）觅食行为与生态位 —— Foraging → Electrolyte
- 1.2（15）交流与学习 —— Communication → Cultural trait
- 1.3（19）感知、捕食与社会行为 —— Echolocation → Social monogamy
- 1.4（13）情绪、性格与驯化 —— Emotion → HIREC

切分写进 `docs/baseline/txt-sources.json`，被校验脚本复核。

**3. 与站内 Science Section 2 有 4 个同名词**
Generalization、Homeostasis、Critical period、Social learning ——
定义措辞不同但语义不冲突。复习主键含 sectionId，跨牌组同名是合法状态
（站内已有先例），**已在站上的牌组一字未动**。

**4. V2.5 的判据也被本轮撞破 —— 同一类坑第二次**
`verify_v25_modules.js` 断言「学科页正好两个 section」，
加了第三个就 FAIL 5 项，打印出的 `3 sections` / `178 cards` 又是**正确新值**。

上一轮（V2.7）已经定下根治办法：**章节行带 `data-section`，判据按 id 逐行核对**。
本轮直接套用，未重犯。

但暴露了一条工作流教训：**一次改动要连带检查所有按行数写的判据**，
别只修被报错的那一个 —— V2.7 修了 v24，V2.8 才发现 v25 也一样。

**5. 派生脚本时 `run_check` 的路由也要改**
V2.8 反向脚本由 V2.7 派生，字符串替换改了 CASES 里的名字与期望，
却漏了 `run_check` 里指向浏览器检查脚本的路径 ——
注入全打向 V2.7 的脚本，2 组报「没抓住」（exit=0，检查器压根没跑）。
→ 派生后先 grep 一遍旧名字，**包括函数体里的路径**。
→ 症状：`exit=0` 且输出里没有该 case 的任何消息 → 多半是路由指错文件。
已写进 CONTEXT §8 第 23 条。

### 校验

| 类别 | 结果 |
|---|---|
| 正向 | `verify_v28_modules.js` 19 项全绿；`verify_txt_sources.py` 60 卡逐卡一致 |
| 反向 | `verify_v28_negatives.py` 10 组、`verify_v25_negatives.py` 14 组、`verify_v24_negatives.py` 13 组、`verify_v27_negatives.py` 10 组、`verify_txt_negatives.py` 6 组 —— **全部抓住** |
| 静态 | build / content（**606 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22-v28 / flashcard-back / overview-progress —— 11 个套件全绿 |
| 文案 | 12 项检查，本轮文件零命中（5 项 FAIL 为 `docs/archive/` 历史遗留） |
| 溢出 | 60 张卡在桌面/平板/手机三档用引擎同一套几何口径实测**零溢出**（最长一条 200 字符，桌面 129px < 可用 202px） |

### 本轮未做（有意排除）

- **CNAD 侧未动**：归档里还有 10 份 CNAD 成品，其中 Art History 那份（86 卡）
  与站内现有的 5 卡不是同一份，换不换仍等用户拍板。
- **站内 Science S1/S2 的 4 个同名词一字未动**（理由见上）。
- **引擎（engine.js）与闪卡样式（flashcards.css）未改动**，受 sha256 冻结保护。

## 附录 · iter-2026-12-16-01 总结与上线记录（V2.8）

### 一句话

CNAP Science **Section 3** 的词库接进 AP 站 ——
**归档里没有成品**，所以复用 V2.7 建的那条「txt 词库直接进站」的路。

### 做了什么

| 变化 | 前后对比 |
|---|---|
| AP 站的牌组 | 8 副 → 9 副（加 Science Section 3） |
| 可学词条 | 546 张 → 606 张（AP 站 601 + AD 站 5） |
| Science | 2 段 → 3 段，Courses 卡由「2 sections · 118 cards」改成「3 sections · 178 cards」 |
| 新牌组 | `ap-science-section3`，60 卡 / 4 章（13/15/19/13） |
| 存档键 | `fx_fc_v1:ap-science-section3`（新命名空间，与其余 8 副不冲突） |

### 三个判断

**1. txt 接入路径第二次复用，规则一字未改**
`tools/import_txt.py` 一行没改，直接跑。
**只做三项排版清理**：① 释义跨行时接回一行 ② 去掉释义开头遗留的分隔破折号
③ 释义首字母大写、句末补句号。
60 条里动了 **4 条**（Diet、Ecological niche、Symbiosis、Social monogamy），
其余 56 条一字未动。

**2. 章节切分仍由主题落点决定**
13/15/19/13，落点语义连贯：

- 1.1（13）觅食行为与生态位 —— Foraging → Electrolyte
- 1.2（15）交流与学习 —— Communication → Cultural trait
- 1.3（19）感知、捕食与社会行为 —— Echolocation → Social monogamy
- 1.4（13）情绪、性格与驯化 —— Emotion → HIREC

切分写进 `docs/baseline/txt-sources.json` 并被 `verify_txt_sources.py` 复核 ——
**章节数是存档契约的一部分**，改了等于改存档地址。

**3. 与站内 Science Section 2 的 4 个同名词，一字未动**
Generalization、Homeostasis、Critical period、Social learning ——
定义措辞不同但语义不冲突。复习主键含 sectionId，跨牌组同名是合法状态。
**已在站上的牌组一个字都不动。**

### 修掉的两个真问题（判据自身）

**1. v25 的判据也被撞破 —— 同一类坑第二次**
`verify_v25_modules.js` 断言「学科页正好两个 section」，加了第三个就 FAIL 5 项。
但它打印的 `3 sections` / `178 cards` **恰恰是正确的新值** ——
站点层是现算的（`courseSections(subject)` 求和 + 各 section 的 cards 求和），
从来没写死过数字。

V2.7 已定下根治办法：**章节行带 `data-section`，判据按 id 逐行核对**。
本轮直接套用，未重犯。

教训写进 `docs/CONTEXT.md` §8：
**一次改动要连带检查所有按行数写的判据** —— V2.7 修了 v24，V2.8 才发现 v25 也一样。

**2. 派生校验脚本时漏改 `run_check` 的路由**
V2.8 反向脚本由 V2.7 派生，字符串替换改了 CASES 里的名字与期望，
却漏了函数体里指向浏览器检查脚本的路径 → 注入全打向旧脚本，
2 组报「没抓住」（exit=0，检查器压根没跑）。

线上脚本也犯过一次同类错：把找 `Social Science` 卡片的逻辑带了过来，
查的其实是社科的卡。

症状很好认：**exit=0 且输出里没有该 case 的任何消息 → 路由指错文件**。
→ 派生后先 grep 一遍旧名字，**包括函数体里的路径**。

### 校验

| 项目 | 结果 |
|---|---|
| 正向 | `verify_v28_modules.js` 19 项全绿；`verify_txt_sources.py` 60 卡逐卡一致 |
| 反向 | `verify_v28_negatives.py` 10 组、`verify_v25_negatives.py` 14 组、`verify_v24_negatives.py` 13 组、`verify_v27_negatives.py` 10 组、`verify_txt_negatives.py` 6 组 —— **全部抓住** |
| 静态 | build / content（**606 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22-v28 / flashcard-back / overview-progress —— 11 个套件全绿 |
| 文案 | 12 项检查，本轮文件零命中（5 项 FAIL 为 `docs/archive/` 历史遗留） |
| 溢出 | 60 张卡在桌面/平板/手机三档，用引擎同一套几何口径实测**零溢出**（最长一条 200 字符，桌面 129px < 可用 202px） |
| 线上 | 两站各 14 项 + Science Section 3 专项 13 项全绿 |

### 本轮未做（有意排除）

- **CNAD 侧未动**：归档里还有 10 份 CNAD 成品（Economics 2 份、Art 1、Music 1、
  Science 2 份、Social Science 3 份、Literature 1），其中 Art History 那份（86 卡）
  与站内现有的 5 卡不是同一份，换不换仍等用户拍板。
- **站内 Science S1/S2 的 4 个同名词一字未动**（理由见上）。
- **引擎（engine.js）与闪卡样式（flashcards.css）未改动**，受 sha256 冻结保护。

### 上线记录

| 项 | 值 |
|---|---|
| 特性分支 | `feature/iter-2026-12-16-01` |
| 合并提交 | `74a5910`（`--no-ff` 合入 main） |
| 标签 | `v1.5.5`（已推远端） |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | AP 站 9 个牌组（含 `ap-science-section3`）；AD 站不含任何 AP 牌组 |
| 线上验收 | `verify_deployed.js` 两站各 14 项 + `verify_deployed_v28.js` 13 项全绿 |
| 回滚 | `git revert <合并提交>` 或 `git checkout v1.5.4` |

**上线五步**（`docs/RESUME-2026-12-15.md` 有同样一份）：

1. `git checkout main && git merge --no-ff feature/iter-2026-12-16-01`
2. `git tag -a v1.5.5`
3. `git push origin main` —— **单独一条命令**，不与 commit 写在一起
4. `git ls-remote --heads origin main` 复核 SHA 与本地一致
5. CF Pages 从 main 自动发布 Production（构建命令留空，直接发已入库的 `site/` 成品）

### 下一轮

- CNAP 侧已接完（4 学科 7 副牌组）
- Social Science Section 4、Science Section 3 均已从 txt 词库接入
- 转 CNAD（10 份成品），其中 Art History 那份要先跟用户确认换不换
- 标签序列：下一个是 `v1.5.6`

## 附录 · iter-2026-12-16-02（V2.9）改动速查

> 主题：把 CNAP Literature **Section 4** 的词库接进 AP 站。
> 与 V2.7 / V2.8 同一条路：归档里没有 Literature S4 成品，交付的是 txt 词库。
> 但这一轮有个**站内没有过的结构**，所以判断比前两轮多一层。

### 已修改与新增的文件

| 文件 | 要点 |
|---|---|
| `docs/sources/ap-literature-section4.txt` | 新增：源词库，逐字保留用户原文（16 条） |
| `content/modules/ap-literature-section4.json` | 新增：Literature Section 4 牌组，16 卡 / 2 章（7/9） |
| `content/sites/ap.json` | Literature 学科下登记「Section 4」一行（现共 2 行） |
| `docs/baseline/content/ap/ap-literature-section4.json` | 新增：该牌组的内容基线快照 |
| `docs/baseline/txt-sources.json` | 补上第三个 txt 牌组的来源登记（源文件 + 章节切分） |
| `tools/import_txt.py` | **修 tidy**：句号在右引号内的句子不再被补出第二个句号 |
| `tools/verify_content.py` | 牌组清单扩到 11 个（含 Literature Section 4） |
| `tools/verify_v29_modules.js` | 新增：本轮专项正向断言（26 项） |
| `tools/verify_v29_negatives.py` | 新增：本轮专项反向验证（13 组缺陷注入） |
| `tools/verify_v26_modules.js` | 判据从「正好一行」改成「这一行在，且对」；Courses 页合计改为现算 |
| `tools/verify_v26_negatives.py` | 补 3 组注入（改名、错链、删行）；期望串支持列表 |
| `tools/verify_v27_modules.js` | 「以句号结尾」的判据改为先剥右引号再判 |
| `tools/verify_v28_modules.js` | 同上 |
| `assets/js/review.js` | 复习中心的行也加 `data-section`：行按 id 识别 |
| `tools/shots.js` | 增加 Literature Section 4 闪卡页截图 |
| `docs/CONTEXT.md` | §4 契约表补 Literature S4 与「两种来源不合并」注记、§7 校验命令、§8 第 24-26 条、§12 文件清单 |

### 新增功能

| 变化 | 前后对比 |
|---|---|
| **AP 站从 9 个牌组变成 10 个** | Literature 多一行「Section 4」 |
| **可学词条从 606 张变成 622 张** | Section 4 的 16 张（AP 站 617 张，AD 站 5 张不变） |
| **Literature 变成 4 个 course section** | Courses 卡由「3 sections · 61 cards」改为「4 sections · 77 cards」 |

### 值得注意的地方

**1. 站内第一次出现「成品合体 + txt 独立」并存**
Literature 的 Sections 1-3 是一份 CNAP 成品装三个 course section，
站内给它**一个入口、一副牌组、一行导航**（§2 第 16 条）。
Section 4 是 txt 词库，没有这个结构。

→ **不合并。**合并就得改产品牌组的 storeKey，
已用过的学生会进度失联（§2 第 15 条）。
→ 于是 Literature 现在是**两行、两副牌组、两个存档键**：
  `Sections 1-3`（61 卡 / 3 章）+ `Section 4`（16 卡 / 2 章）。
→ Courses 卡的数字仍是对的：**4 sections**（3 + 1），
因为它数的是 course section，不是行数 —— 站点层现算，从来没写死过。

**2. 章节切分：先切了 7/6/3，又改成 7/9**
第一次按 16 条的表面主题切了三章（叙事 7 / 修辞 6 / 诗歌与反讽 3），
切完一看：`Simile` 在第二章、`Metaphor` 在第三章 —— **这对姊妹词被拆开了**，
而第三章只有 3 张。
原文的自然主题边界在 `Details | Symbol` 之间（叙事要素 → 语言手法），
改成 **7/9** 后语义连贯：1.1 叙事要素与冲突，1.2 修辞手法与诗歌。
→ 章节切分是决定，写进 `docs/baseline/txt-sources.json` 并被校验复核。
→ **切分要在导入后回头看一遍落点**，不能只看数字加起来对不对。

**3. `.”` 结尾的句子，把清洗规则和判据一起改了**
Simile 与 Metaphor 的释义以 `.”` 结尾（句号在右引号内）。
清洗规则原写「定义以句号结尾」，用的是 `text.endswith('.')` ——
对 `…or “as.”` 判成「没结尾」，于是**补出第二个句号**：`。”.`。

站内其实早就有这种卡片（`First-Person Point of View` 结尾是 `“I.”`），
只是 txt 词库前两份恰好没有，撞不上。

→ 修清洗规则：先剥掉结尾的右引号再判句号（`import_txt.ends_sentence`）。
→ **连带修判据**：本轮新写的判据也用了 `/\\.$/`，直接 FAIL 了两条卡片 ——
  判据自身是 bug（第三次同类）。`verify_v27/28_modules.js` 里同一个写法一起改，
  否则将来任何 txt 牌组碰到这种卡片就会误报。
→ 回归验证：已有两个 txt 牌组**逐卡差异 0**，未被这次改动影响。

**4. 判据写死「行数」在第三个学科上撞破 —— 第三次同型**
`verify_v26_modules.js` 断言 Literature 学科页「正好一行」。
本轮加了 Section 4 一行，它就 FAIL —— 而它打印的
`4 sections` / `77 cards` **恰恰是正确新值**（站点层现算）。

V2.7 修了 v24（Social Science），V2.8 修了 v25（Science），
本轮才发现 v26（Literature）也一样 —— **同一个坑，第三个学科。**

→ 所以办法必须是**一次性的**：改判据时把这一类判据全部找出来一起改，
  而不是等报错再改下一个。
→ 改法与 V2.7 一致：行带 `data-section`，判据按 id 逐行核对；
  Courses 页的学科合计改为**从 `LH_SITE` 现算**。
→ **顺带补了一处**：`review.js` 的行原来没有 `data-section`，
  只有学科页有。复习中心同样要按 id 认行，于是给它也加上了。

**5. 「构建先拦下」不等于「浏览器判据无效」—— 两件事分开验**
注入「把 Section 4 并进产品牌组」，构建阶段先报
`duplicate terms`（三个同名词撞车），浏览器检查根本没机会跑。

期望串要同时列出构建与浏览器两条消息（§8 第 20 条，V2.7 已定）。

但**不能就此认为浏览器判据是有效的** —— 单独把卡片改名后合并
（绕开重复词检查），浏览器判据照样报
`the product deck is untouched` 与
`the courses page counts every card of the subject`。
→ **两道关都要单独验一遍**，别用一道的通过替另一道背书。

### 校验

| 类别 | 结果 |
|---|---|
| 正向 | `verify_v29_modules.js` 26 项全绿；`verify_txt_sources.py` 16 卡逐卡一致 |
| 反向 | `verify_v29_negatives.py` 13 组、`verify_v26_negatives.py` 16 组、`verify_v25_negatives.py` 14 组、`verify_v24_negatives.py` 13 组、`verify_v27_negatives.py` 10 组、`verify_v28_negatives.py` 10 组、`verify_txt_negatives.py` 6 组 —— **全部抓住** |
| 静态 | build / content（**622 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22-v29 / flashcard-back / overview-progress —— 12 个套件全绿 |
| 文案 | 12 项检查，本轮文件零命中（5 项 FAIL 为 `docs/archive/` 历史遗留） |
| 溢出 | 16 张卡在桌面/平板/手机三档用引擎同一套几何口径实测**零溢出**（最长一条 170 字符，桌面 97px < 可用 202px） |
| 回归 | tidy 改动后，已有两个 txt 牌组逐卡差异 **0** |

### 本轮未做（有意排除）

- **CNAD 侧未动**：归档里还有 10 份 CNAD 成品，其中 Art History 那份（86 卡）
  与站内现有的 5 卡不是同一份，换不换仍等用户拍板。
- **站内 Literature Sections 1-3 成品一字未动**：
  61 卡 / 3 章 / `fx_fc_v1:ap-literature-sections1-3` 原样保留。
- **站内 3 个同名词一字未动**：External Conflict、Internal Conflict、Symbol
  —— 站内 Sections 1-3 已有这三条，定义措辞不同但语义不冲突。
  复习主键含 sectionId，跨牌组同名是合法状态（站内已有先例）。
- **引擎（engine.js）与闪卡样式（flashcards.css）未改动**，受 sha256 冻结保护。

## 附录 · iter-2026-12-16-02 补充 · 行标题括号标注（V2.9 追加项）

> 用户在验收预览站时提出：Section 4 的标题要带括号标注
> `First Four Shorter Selections`（说明这一段包含哪些选读）。

### 改了什么

| 文件 | 要点 |
|---|---|
| `content/sites/ap.json` | Literature Section 4 行标题改为 `Section 4 (First Four Shorter Selections)` |
| `tools/build.py` | `SECTION_TITLE` 正则扩展为容忍一个括号后缀；括号里**带数字一律拒绝** |
| `tools/verify_build_titles.py` | 新增：行标题规则的专项判据（25 项标题 + 3 项构建拒绝） |
| `tools/verify_v29_modules.js` | 新增 1 项断言：括号标注不改变 course sections 计数 |
| `tools/verify_v29_negatives.py` | 新增 1 组注入：括号里塞第二个数字 |
| `docs/CONTEXT.md` | §4 加标注说明、§7 加校验命令、§8 新增第 27 条 |

### 一个必须守住的约束

**章节数是从行标题里读出来的。**
`build.course_section_count('Section 4 (First Four Shorter Selections)')` 必须仍是 **1**，
否则 Courses 卡的 Literature 数字会从「4 sections」变成别的值。

→ 正则扩展后**必须回归验证原有行为不变**：
  不含括号的 15 个标题样本，改前改后解析结果**差异 0**。

### 为什么括号里不能有数字

`Section 4 (2 Sections)` 会有两个数字：标题说 4，括号说 2。
站点显示的那个（4）来自标题前半段 —— 两个数字可能对不上，
所以构建**直接拒绝**这种标题，而不是挑一个。

同理拒绝：括号位置不对（`(Section 4)`）、括号不闭合、括号嵌套。

### 括号只加在行标题，不加在引擎字段

| 位置 | 字段 | 加括号？ | 为什么 |
|---|---|---|---|
| 学科页 / 复习中心 / 复习会话的行 | `sites/ap.json` 的 `title` | ✅ 加 | 这是显示文本 |
| 闪卡页欢迎屏 | 模块的 `subjectLine` | ❌ 不加 | 引擎/牌组的身份字段 |
| 引擎内部标签 | 模块的 `sections[].label` | ❌ 不加 | 引擎字段，不是显示文本 |

### 判据自身的问题（这一轮又抓到一次）

写完 `verify_build_titles.py` 后，故意把规则改坏做反向验证：

1. **去掉「括号里带数字就拒绝」的检查** → 脚本报出 4 项不符 ✅ 判据有效
2. **把括号支持整个从正则删掉** → 脚本**自己抛异常崩溃**，
   在第一个 case 就停了，看起来像「只发现一个问题」

→ 第 2 条是判据自身的缺陷：**规则崩了 ≠ 规则不成立**，
但脚本崩了它就没报。修法：把异常也当成一次失败
（`except Exception` → 记为失败并继续），且区分
「构建**主动拒绝**」与「构建**崩溃**」——
后者靠 stderr 里有没有 `Traceback` 判断，
崩溃不算「正确拒绝了」。

→ 顺带确认：脚本退出码正常（0 / 1）。
  我第一次测时用 `cmd | tail` 再读 `$?`，读到的是 `tail` 的退出码，
  不是脚本的 —— **测退出码要直接跑，不要接管道**。

### 校验

| 类别 | 结果 |
|---|---|
| 标题规则 | `verify_build_titles.py` 25 项标题 + 3 项构建拒绝，全绿 |
| 反向 | 注入「括号里塞数字」被抓住；改坏规则时脚本报出对应项 |
| 回归 | 不含括号的 15 个标题样本，改前改后解析差异 **0** |
| 正向 | `verify_v29_modules.js` 27 项全绿 |
| 反向 | `verify_v29_negatives.py` 14 组全抓 |
| 静态 | build / content（622 卡）/ baseline / css-vars / cnap-sources / txt-sources 全绿 |
| 浏览器 | browser 232 / file-mode 23 / v22-v29 / flashcard-back / overview-progress —— 12 个套件全绿 |
| 视觉 | 桌面端一行放下；手机端正确换行成两行，无溢出无截断 |

---

## 附录 · iter-2026-12-16-02 补充二 · 验收时补上「零溢出」判据（V2.9 追加项）

> 验收前发现：「零溢出」以前只是一句口头结论 —— 没有可复跑的脚本。
> 迭代日志里写了「16 卡在桌面/平板/手机三档零溢出」，
> 但**没人能重跑这句话**。补一个。

### 新增

`tools/verify_card_overflow.js` —— 真打一轮，用引擎自己那套口径量：

| 项 | 内容 |
|---|---|
| 量法 | 文字块高 vs 卡面内容盒高（`clientHeight` 减上下 padding），正反两面都量 |
| 视口 | 桌面 1440×950 / 平板 820×1180 / 手机 390×844 |
| 走位 | 每章真打一轮（点「I know」推进），不是往页面上塞文本 |
| 输出 | 每档视口测了多少张卡、最紧的那张余多少 px、最长的释义多少字符 |
| 退出码 | 有溢出 → 1，无 → 0 |

### 写这个脚本时自己踩了三个坑

**1. 章节要按位置找，不能按 id 找**
引擎把章节 id 重编号成 `chapter1 / chapter2`，数据文件里还是 `1.1 / 1.2`。
按 id 匹配 → 全部落空 → 脚本报「0 张卡，零溢出」——
**假绿比报错更坏**，它让人以为测过了。

**2. 必须等卡面落定再量**
引擎翻卡时先写新释义、翻转结束后才写词条。
中途取样读到的是「还没上屏的卡」，量出来的数字是假的。
判据用 `state.transitioning` / `state.swapping` 判断是否落定。

**3. 计数与判据要分开**
去重集合只用于计数（「测了多少张不同的卡」），
几何判据**每次都要跑** —— 写成同一个 `if` 里，
第二个视口会整个跳过后续检查，同样是假绿。

### 反向验证：必须造出真溢出

引擎会自动缩字（`is-long` → `is-verylong` → 连续缩 1~2px，下限 12.8px）。
第一次注入一条「长一点的」释义（约 355 字符），
引擎缩到 16.32px 就装下了 —— **判据没抓到**。

→ 说明**普通的超长文本测不出溢出**，引擎本来就兜得住。
→ 改成注入约 2000 字符（缩到下限仍装不下），
  判据报出 3 处（desktop 456>202 / tablet 476>256 / phone 892>288），退出码 1 ✅
→ 恢复产物后复跑，全绿。

### 顺手修的两处

- `verify_deployed_v28.js` / `verify_deployed_v29.js` 的 usage 提示
  都写着 `verify_deployed_v27.js` —— 派生时漏改。
- 溢出脚本的站点由牌组名判断（`ad-` 开头 → AD 站），不写死 `ap`。

### 全站跑完的结果

11 副牌组（AP 10 + AD 1）在三档视口下**逐卡零溢出**：

| 牌组 | 卡数 | 最紧余量 |
|---|---|---|
| ap-literature-section4（本轮新增） | 16 | 105px |
| ap-literature-sections1-3 | 61 | 138px |
| ap-fine-arts-sections1-3 | 71 | 105px |
| ap-social-science-section4 | 67 | 73px |
| ap-social-science-section3 | 77 | 105px |
| ap-social-science-section2 | 63 | 105px |
| ap-social-science-section1 | 84 | 73px |
| ap-science-section3 | 60 | 73px |
| ap-science-section2 | 79 | 73px |
| ap-science-section1 | 39 | 73px |
| ad-art-history-section1 | 5 | 138px |

最长的释义是 Science S1 的 `Imprinting`（258 字符），
最紧的是 Social Science 的 `Internally displaced person (IDP)`（221 字符，
桌面余 73px）。

### 验收全量结果

| 类别 | 结果 |
|---|---|
| 静态 | build / content（**622 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources / build-titles 全绿 |
| 浏览器 | 12 个套件全绿（browser 232 / file-mode 23 / v22-v29 / flashcard-back / overview-progress） |
| 反向 | v23-v29 + txt 共 **84 组**缺陷注入全部抓住（5/10/14/15/10/10/14/6） |
| 溢出 | 11 副牌组 × 3 视口逐卡实测，零溢出；判据反向验证有效 |
| 线上 | 预览站两站各 14 项通用 + Section 4 专项 13 项全绿；404 真实 |
| 站点隔离 | AD 预览站 `site.js` 无任何 literature 字样；生产站仍无 `literature-section4` |
| 文案 | 本轮文件零命中（5 项 FAIL 均为 `docs/archive/` 历史遗留） |

---

## 附录 · iter-2026-12-16-02 总结与上线记录（V2.9）

### 上线记录

| 项 | 值 |
|---|---|
| 特性分支 | `feature/iter-2026-12-16-02` |
| 合并提交 | `fc3de8d`（`--no-ff` 合入 main） |
| 标签 | `v1.5.6`（已推远端，指向 `fc3de8d`） |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | AP 站 **10 个牌组 / 617 张卡**（含 `ap-literature-section4` 16 卡 / 2 章）；AD 站 1 个 / 5 张，**零交叉** |
| 线上验收 | `verify_deployed.js` 两站各 14 项 + `verify_deployed_v29.js` 13 项全绿；两站 404 真实 |
| 站点隔离 | AD 生产站 `site.js` 无任何 literature 字样；AD `modules.js` 无任何 `ap-` 牌组 |
| 回滚 | `git revert fc3de8d` 或 `git checkout v1.5.5` |

**上线五步**（`docs/RESUME-2026-12-15.md` 有同样一份）：

1. `git checkout main && git merge --no-ff feature/iter-2026-12-16-02`
2. `git tag -a v1.5.6`
3. `git push origin main` —— **单独一条命令**，不与 commit 写在一起
4. `git ls-remote --heads origin main` 复核 SHA 与本地一致
5. CF Pages 从 main 自动发布 Production（构建命令留空，直接发已入库的 `site/` 成品）

### 本轮交付

- 新增牌组 `ap-literature-section4`（**16 卡 / 2 章**：7/9），
  `storeKey fx_fc_v1:ap-literature-section4`。
- Literature 变成 **4 个 course section / 77 张卡**；
  AP 站 9 副 → **10 副**，601 → **617 卡**（AP 617 + AD 5 = **622 卡**）。
- 行标题带括号标注：`Section 4 (First Four Shorter Selections)`。
- 与站内 Sections 1-3 **不合并**（保住旧牌组的存档键，学生进度不失联）。

### 下一轮

- CNAP 侧已接完（4 学科 8 副牌组）
- Social Science S4、Science S3、Literature S4 均已从 txt 词库接入
- 转 CNAD（10 份成品），其中 Art History 那份要先跟用户确认换不换
- 标签序列：下一个是 `v1.5.7`

---

## 附录 · iter-2026-12-16-03 · V3.0：接入 CNAP Fine Arts Sections 4 与 5（两个独立牌组）

> 本轮从 V2.9 的断点续接。接手时 `tools/import_txt.py` 已重写完，源 txt 已建立，
> 但规则改造、模块生成、导航登记、判据、校验、部署、文档都还没做。
>
> 🔴 **本段记了两版**：首版把 Section 4 与 Section 5 合成了一个牌组，
> **验收不通过**（两者是课程里两个独立的 Section），
> 随后拆成两个独立牌组。下面按「首版 → 修正」写。

### 交付什么（最终）

| 项 | 值 |
|---|---|
| 新增牌组 | `ap-fine-arts-section4`（**37 卡 / 2 章**：19/18） |
| | `ap-fine-arts-section5`（**56 卡 / 3 章**：21/17/18） |
| storeKey | `fx_fc_v1:ap-fine-arts-section4` / `fx_fc_v1:ap-fine-arts-section5` |
| 源文件 | `docs/sources/ap-fine-arts-section4.txt`（38 行 = 1 标题 + 37 卡） |
| | `docs/sources/ap-fine-arts-section5.txt`（57 行 = 1 标题 + 56 卡） |
| 导航行 | `Section 4` / `Section 5` |
| Fine Arts | **3 行** / **5 个 course section**（3+1+1）/ 164 张卡 |
| 全站 | 622 → **715 张卡**（AP 710 + AD 5） |

两份源文件**拼起来与用户原文逐字节一致**（拆分验证过）。

### 首版错在哪

首版判断是「一份 txt 词库覆盖两节 → 一个牌组、一行导航」，
照 Literature 的「两种来源不合并」先例推出来的。**这个判断是错的。**

Literature 的两行是**两种来源**：CNAP 成品装 Sections 1-3、
txt 词库装 Section 4 —— 天然是两个入口。
本轮的两个 Section 来自**同一份词库**，而课程把它们写成两个独立的 Section。
合成一行 `Sections 4-5` 等于让一行代表两段没人称作一段的课。

修正后的做法：**一份词库只带一个 course section**，
各带一份源文件、各成一个牌组、各有各的存档键与行标题。

### 第二次验收：括号名也是自己加的，删掉

首版给两行加了括号里的课程名 —— `Section 4 (Global Currents)` /
`Section 5 (Journeys of Hope)`。理由是照 Literature
`Section 4 (First Four Shorter Selections)` 的先例。
**验收不通过：用户没要求加，不许自己加。**

那个先例成立的前提是**用户在 V2.9 任务里点名要了那个括号名**，
不是可以照搬的惯例。「有先例」不等于「可以自己加」。

→ 行标题改回 `Section 4` / `Section 5`，
  `subjectLine` 改回 `AP Fine Arts Section 4` / `AP Fine Arts Section 5`
  （站内 13 个牌组的惯例，没有例外）。
→ 源文件里那两行标题**仍逐字保留** —— 那是存档义务，
  站内显示是产品决定，两件事分开。
→ 教训写进 CONTEXT §8 第 36 条。

成品牌组 `ap-fine-arts-sections1-3` **一个字都没动**：
71 卡 / 3 章 / 24-24-23 / 存档键原样，反向验证专门验了这一条。

### 行标题规则：先放宽、验收后收紧

首版为了容下 `Sections 4-5` 一行，把「区间必须从 1 起」放宽成
「区间可从任意数字起」，改由学科级「不重不漏」接管。
**拆分之后这条放宽就没有存在理由了**，收回去：

- 标题级：区间只能从 1 起（`Sections 4-5` → 拒绝）；
- 学科级：一个学科的所有行合起来必须把 course section 1..N
  **覆盖齐、不重不漏**（`build.py` 的 `subject_sections()`）。

| 缺陷 | 首版规则 | 修正后 |
|---|---|---|
| `Sections 1-3` + `Sections 4-5` | 接受 | **拒绝**（区间不从 1 起） |
| `Sections 1-3` + `Section 4` + `Section 5` | 接受 | 接受（覆盖 1..5） |
| `Sections 1-3` + `Section 4` + `Section 6` | 拒绝 | 拒绝（漏了 Section 5） |
| `Sections 1-3` + `Sections 3-4` + `Section 5` | 拒绝 | 拒绝（两行抢 Section 3） |

后两条是首版**根本没管**的：重复计数会让站内显示的 section 数
（求和）与真实的 course section 数不符。

### 验收意见写进了工具，不只是改了一次数据

- **导入器拒绝一份说了两节的词库**（`import_txt.py`）：
  要求拆成两个文件分别导入 —— 这次合并没法再犯。
- **反向验证专门注入「把两节合并回一行」**，构建当场拒绝
  （`does not say how many course sections`）——
  验收意见成了判据，而不是一次性修改。

### 牌组自称的 course section 与行标题互相核对

txt 牌组的模块带 `courseSections`（从源文件标题行读出来的 `[4]` / `[5]`），
行标题说的是同一件事的另一种说法。两处独立记录若不核对，
改一处不改正处，站内显示的 section 数与牌组实际装的就对不上。

→ 构建阶段核对：模块的 `courseSections` 必须等于行标题区间的展开。
→ 反向验证注入「Section 4 的行标题改成 `Section 5`」，构建当场拒绝。

### 词条尾部的方括号标记

源文件里 `in Pursuit of Venus [infected]` 带了清单作者留的批注。
站内 606 个词条无一带方括号 → 卡面上撞见一个看不懂的括号没有意义。
→ 清洗规则加第 4 项：词条尾部方括号标记去掉，**词条本身不动**。
→ 源文件逐字保留（`docs/sources/` 里那行仍带标记），清洗只发生在站内模块一侧。

### 章节切分：按作品组边界

Section 4（37 卡）切 2 章：

| 章 | 张数 | 覆盖 |
|---|---|---|
| 1 | 19 | 北极航路与普雷特画派 + 毛利/太平洋影像装置 |
| 2 | 18 | 奥斯曼与东方主义 + 墨西哥 + 离散与黑人艺术 |

Section 5（56 卡）切 3 章：

| 章 | 张数 | 覆盖 |
|---|---|---|
| 1 | 21 | 浪漫主义艺术歌曲与其技法 |
| 2 | 17 | 摇滚与民谣流行 |
| 3 | 18 | 音乐剧与影视配乐 |

### 导入器扩展（V2.9 断点处已重写，本轮验证后定稿）

- **识别标题行**：`Section 4 Global Currents` 这样的行声明它带的是哪一节。
  判据是**两个条件同时成立**：上一张卡的释义已完句 **且** section 号递增 ——
  只看一个都会误判（一个把续行读成标题，一个把定义读成标题）。
- **拒绝一份说了两节的词库**（验收后加）：要求拆开分别导入。
- **共用一个读法**：导入器与校验器都调 `cards_from_source()`，
  「源文件怎么读」只有一处定义，不会两边跑偏。
- **连带修**：`verify_txt_sources.py` 还在调签名已变的 `parse_source()`，改为共用入口。

### 本轮撞出的真问题

1. **反向验证污染构建产物，而「树干净」不覆盖产物**
   —— 注入「删掉成品牌组一张卡」后重建站点，撤销时只还原源文件、**不重建产物**
   → `site/ap/assets/data/modules.js` 留着那张被删的卡。
   下一轮 `verify_v26_modules.js` 报「成品牌组 70 卡 ≠ 71 卡」，
   看起来像成品牌组被改了，实际是**产物陈旧**。
   `tracked_files()` 原本只列 `assets/content/templates/tools/docs`，**不含 `site/`**
   → 残留对「树干净」完全隐形。
   **修法**：新增 `product_files()`，反向验证跑完**先重建再比对**，产物与源一起纳入 digest。
   v29 与 v30 两个脚本都改了。

2. **json 缩进错了也能解析，后果是「行被悄悄丢掉」**
   —— 编辑 `content/sites/ap.json` 时把 `sections` 数组提前闭合，
   JSON 依然合法，但那一行学科被挪到了数组外面，构建照跑、导航少一行、零报错。
   反向验证脚本开头的「json 往返一致」检查抓到了它 ——
   **排版检查恰好是这类错误的哨兵**。

3. **跨牌组重名要查，但不用改**
   —— `Portolan chart` 与 `Sequence` 在新词库里各出现一次，
   也都在成品牌组 `ap-fine-arts-sections1-3` 里。
   Literature 已有先例（Symbol / External / Internal Conflict），
   **跨牌组同名合法**：复习主键含 sectionId，跨牌组同名不冲突。
   站内 606 个词条逐个比对新词库，**无内部重复**。

4. **`verify_build_titles.py` 改了行标题却不重建产物**（验收后撞出）
   —— 它拿真 `ap.json` 做注入：改标题 → 构建 → 还原。还原的只是源文件，
   产物留在了最后一次注入的变体上。接着跑的反向验证把当前产物当基线
   → 比对必然不等 → 报「树不干净」，而真正的错在**上一个脚本**。
   **修法**：收尾时重建一次产物再比对。
   同一类错见第 1 条 —— **凡是会重建的脚本，收尾都必须重建**。

5. **CNAP 归档目录被重组，按相对路径找就找不到成品**
   —— 归档从 `产品侧/学术备战支持/闪卡html/` 挪进
   `学术备战学习游戏包/闪卡/闪卡html （初级站）/初级站/`，
   里面目录也改名（`AP_Flashcards/` → `CNAP_Flashcards html/`）。
   登记里记的是相对路径 → 七个成品全部「不在归档里」。
   **修法**：登记改成按**成品文件名**定位 —— 先试登记里的路径，
   找不到就按文件名在归档里找；归档里 17 个 html 文件名**全不重名**，
   找到多个则报错而不是随便挑一个。
   归档是用户的地盘，会挪会改 → **判据不能钉死在路径上**。

### 校验

| 类别 | 结果 |
|---|---|
| 静态 | build / content（**715 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources / build-titles 全绿 |
| 浏览器 | v24-v30 专项全绿；browser 232 项 / file-mode 23 项 / v22 / v23 / flashcard-back / overview-progress 全绿 |
| 反向 | v30 **23 组**缺陷注入全部抓住；v29 与 v30 跑完**产物逐字节归位** |
| 溢出 | 两个新牌组 × 3 视口逐卡实测，**零溢出** |
| 行标题 | 标题级 + 学科级各一组，全绿 |
| 站点隔离 | AD 站 `site.js` 无任何 fine-arts 字样 |

### 本轮未做（有意排除）

- **不合并成品牌组**：`ap-fine-arts-sections1-3` 一个字没动，
  合并就得改 storeKey，已用过的学生会进度失联。
- **不改站内 606 个既有词条**：`Portolan chart` / `Sequence` 的重名不动。
- **不部署生产站**：本轮先出预览站供验收，验收通过后再合并 main、打标签、发生产。

### 下一轮

- 标签序列：下一个是 `v1.5.7`
- CNAD（10 份成品）侧待接，其中 Art History 那份要先跟用户确认换不换

---

## 附录 · iter-2026-12-16-03 总结与上线记录（V3.0）

> 主题：把 CNAP 做好的 Fine Arts Section 4 与 Section 5 两份词库接进 AP 站。
> 归档里没有这两份成品，走 txt 词库路线。

### 一句话总结

一个 course section 一副牌组，各存各的存档键；
行标题只写编号，不加自己编的名字。

### 交付内容

| 项 | 值 |
|---|---|
| 新增牌组 | `ap-fine-arts-section4`（37 卡 / 2 章：19/18） |
| | `ap-fine-arts-section5`（56 卡 / 3 章：21/17/18） |
| storeKey | `fx_fc_v1:ap-fine-arts-section4` / `fx_fc_v1:ap-fine-arts-section5` |
| 源文件 | `docs/sources/ap-fine-arts-section4.txt`（38 行 = 1 标题 + 37 卡） |
| | `docs/sources/ap-fine-arts-section5.txt`（57 行 = 1 标题 + 56 卡） |
| 导航行 | `Section 4` / `Section 5` |
| Fine Arts | **3 行** / **5 个 course section**（3+1+1）/ 164 张卡 |
| 全站 | 622 → **715 张卡**（AP 710 + AD 5），AP 站 10 → 12 副牌组 |

两份源文件**拼起来与用户原文逐字节一致**（拆分时验证过）。
成品牌组 `ap-fine-arts-sections1-3` **一个字没动**（71 卡 / 3 章 / 24-24-23）。

### 规则改造：不是加一条，是把一条升级

**行标题的区间从「只能从 1 起」放宽过一轮，又收回。**

首版为容下合并行 `Sections 4-5`，把「区间必须从 1 起」改成「可从任意数字起」；
验收拆开后，这条放宽**没有存在理由** → 收回。

但课标里 Fine Arts 确实有 5 个 course section，站上要显示 5 而不是 3。
这条需求靠**学科级约束**满足：一个学科的所有行合起来必须把
course section 1..N **覆盖齐、不重不漏**（`build.py` 的 `subject_sections()`）。

于是旧规则没管、现在管住的场景多了两类：

| 缺陷 | 旧规则 | 现在 |
|---|---|---|
| `Sections 1-3` + `Section 5` | 拒绝（区间不从 1 起） | 拒绝（**漏了 Section 4**） |
| `Sections 1-3` + `Sections 3-5` | 拒绝 | 拒绝（**两行抢 Section 3**） |

后两类是旧规则**根本没管**的：重复计数会让站内显示的 section 数
（求和）与真实的 course section 数不符。

**牌组自称的 course section 与行标题互相核对** ——
txt 牌组的模块带 `courseSections`（从源文件标题行读出），
行标题说的是同一件事。两处独立记录若不核对，改一处不改正处，
站内会显示「2 个 course section」而牌组实际装的是别的。
→ 构建阶段核对，反向验证注入「行标题说另一节」，构建当场拒绝。

**词条尾部的方括号标记不是词条的一部分** ——
源文件里 `in Pursuit of Venus [infected]` 带了清单作者留的批注。
站内 606 个词条无一带方括号 → 卡面上撞见一个看不懂的括号没有意义。
→ 清洗规则加第 4 项。**源文件逐字保留**，清洗只发生在站内模块这一侧。

### 两次验收，两处判断错了

**第一次：把两节合成一行。**
首版判断是「一份 txt 词库覆盖两节 → 一个牌组、一行导航」，
照 Literature 的「两种来源不合并」先例推出来的。
那个推理有漏洞：Literature 的两行是**两种来源**（成品 / txt），天然两入口；
本轮两节来自**同一份词库**，且课程把它们写成两个独立的 Section。
→ **验收不通过**，拆成两份源文件、两个牌组、两行导航。

**第二次：给行标题加了括号里的课程名。**
首版理由是「照 Literature `Section 4 (First Four Shorter Selections)` 的先例」。
**那个先例是用户在 V2.9 任务里点名要的**，不是可以照搬的惯例。
→ **验收不通过：用户没要求，不许自己加**，括号名删掉。

两条教训都写进了工具与文档，不只是改一次数据：

- `import_txt.py` **拒绝一份说了两节的词库**，要求拆开分别导入
- 反向验证专门注入「把两节合并回一行」→ 构建当场拒绝
- 反向验证注入「行标题说另一节」→ 构建当场拒绝（交叉核对）
- CONTEXT §8 第 36 条 + MEMORY.md「内容与交付」第 39 条：
  **没有用户明确要求，不得自行添加显示名**；
  「有先例」不等于「可以自己加」，先例成立的前提是用户认可过它

### 本轮撞出的两个真问题

1. **反向验证污染构建产物，而「树干净」不覆盖产物** ——
   注入后重建站点，撤销时只还原源文件、**不重建产物** → 产物留着被删的卡。
   下一轮判据报「成品牌组 70 卡 ≠ 71 卡」，实际是**产物陈旧**。
   `tracked_files()` 不含 `site/` → 残留完全隐形。
   → 新增 `product_files()`，跑完**先重建再比对**；v29 与 v30 都改。
   **用真实残留场景验证过新检查抓得到。**

2. **CNAP 归档目录被重组，按相对路径找就找不到成品** ——
   归档挪进 `学术备战学习游戏包/闪卡/闪卡html （初级站）/初级站/`，
   里面目录也改名（`AP_Flashcards/` → `CNAP_Flashcards html/`），
   登记里记的相对路径全部失效 → 七个成品都「不在归档里」。
   → 登记改成按**成品文件名**定位（先试路径，再按文件名找；
   归档里 17 个 html 文件名全不重名，找到多个则报错而不是挑一个）。
   **归档是用户的地盘，会挪会改 → 判据不能钉死在路径上。**

另有两处同类问题：`verify_build_titles.py` 改了行标题却不重建产物
（下一个脚本拿它当基线 → 报「树不干净」，而真正的错在上一个脚本）；
编辑 `content/sites/ap.json` 时缩进错了也能解析，
后果是「行被悄悄丢掉」、零报错 —— 反向验证的 json 往返检查抓到了它。

### 校验

| 类别 | 结果 |
|---|---|
| 静态 | build / content（**715 卡**逐条对账）/ baseline / css-vars / cnap-sources / txt-sources / build-titles 全绿 |
| 浏览器 | v26-v30 专项全绿（v30 **46 项**）；browser 232 / file-mode 23 / flashcard-back 42 / overview-progress 26 / v22 80 / v23 32 项全绿 |
| 反向 | v30 **23 组**注入全部抓住（含「合并回一行」「行标题说另一节」）；v29 与 txt 也全绿，跑完**产物逐字节归位** |
| 溢出 | 两个牌组 × 3 视口逐卡实测，**零溢出**（最长释义 167 字符，最紧余 105px） |
| 文案 | check_copy P0/P1/P2 **12 项全 PASS** |
| 站点隔离 | AD 站 `site.js` 无任何 fine-arts 字样，AD 产物逐字节未动 |

### 上线记录（已完成）

| 项 | 值 |
|---|---|
| 特性分支 | `feature/iter-2026-12-16-03`（4 个提交：`58d3276` / `fa67261` / `88cbccd` / `e6dc4a1`） |
| 合并提交 | `0f15f6c`（`--no-ff` 合入 main） |
| 标签 | `v1.5.7` |
| GitHub 远端 main | `0f15f6c` —— 与本地一致，`git status -sb` 无 ahead/behind |
| 线上 | AP `learning-hub-ap.pages.dev` ｜ AD `learning-hub-ad.pages.dev` |
| 生产产物核对 | **7 个文件线上与本地逐字节一致**（site.js / modules.js / flashcards.html / subject.html / courses.html，两站） |
| 线上验收 | `verify_deployed_v30.js` 32 项 + `verify_deployed.js` 两站各 14 项，全绿 |
| 生产站规模 | AP 站 **12 副牌组 / 16 个 course section / 710 张卡**；AD 站 1 副 / 5 张 |
| 回滚 | `git revert 0f15f6c` 或 `git checkout v1.5.6` |

CF Pages 从 main 自动发布（构建命令留空，直接发已入库的 `site/` 成品）。

### 下一轮

- 标签序列：下一个是 `v1.5.8`
- CNAD（10 份成品）侧待接，其中 Art History 那份要先跟用户确认换不换

---

## iter-2026-12-17-01 — V3.1：Courses 改名 Subjects（页面、导航与路径同步）

**分支**：feature/iter-2026-12-17-01
**版本**：v1.5.8
**线上地址**：
- AP：https://learning-hub-ap.pages.dev
- AD：https://learning-hub-ad.pages.dev

### 改动

**页面改名（站点层）**

- `courses.html` → `subjects.html`，视图 id `courses` → `subjects`
- 侧栏标签 `Courses` → `Subjects`，页面标题同改
- 面包屑 `Courses / <学科>` → `Subjects / <学科>`；返回键指向 `subjects.html`
- 学科页的返回键文案 `Back to Courses` → `Back to Subjects`
- 404 页文案：`open Courses to pick a subject` → `open Subjects to pick a subject`
- CSS 类名 `.course-*` → `.subject-*`（`.subject-list` / `.subject-row` / `.subject-thumb` /
  `.subject-body` / `.subject-title` / `.subject-sub` / `.subject-side`）
- `tools/build.py` 的 `SITE_PAGES` 同步；`tools/shots.js` 的截图页清单同步

**旧路径跳转**

- 站点根新增 `_redirects`：`/courses /subjects 301`。已分享出去的旧链接仍然可用，
  落到新页面；`courses.html` 本身从产物里移除（`RETIRED_PAGES`），不留空壳页。

### 🔴 「course」这个词在本项目有两个含义，改名只动其中一个

| 含义 | 例子 | 本轮处理 |
|---|---|---|
| **页面名**（站内导航层级） | Courses → Subjects、`courses.html`、`.course-row` | **改名** |
| **AP 课程大节**（课程体系里的 Section 1/2/3） | `courseSections()`、`courseSections` 数据字段、`"3 sections"` 文案 | **一字不动** |

第二类指的是 AP 课程本身的 Section（Fine Arts 的 Section 4、Science 的 Section 2），
与站内导航层级无关。误改会连带破坏 `content/modules/*.json` 的数据契约、
`verify_content.py` 的逐卡核对与 V3.0 刚定下的「一份词库只带一个 course section」规则。

因此以下全部保留原样：`build.py` 的 `course_section_span()` / `course_section_count()` /
`subject_sections()`、`courseSections` 数据字段、`site.js` 的 `courseSections(subject)`、
界面上的 `plural(courseSections(subject), 'section')` 文案，以及全部反向验证脚本里
与 course section 相关的期望串。

### 校验脚本同步（判据强度不变，只换标识）

- `verify_browser.js`（232 项）、`verify_file_mode.js`、`verify_v23_ui.js`、
  `verify_v24`~`verify_v30_modules.js`、`verify_deployed_v27`~`verify_deployed_v30.js`：
  页面路径、导航文本断言、CSS 选择器全部换成 subjects
- `verify_v23_negatives.py` 的期望串改为 `the subjects page carries no arrow button`
  —— 期望串必须与新判据逐字一致，否则反向验证会「假 FAIL」
- `verify_v22_negatives.py` 注入的路径行文本 `Courses` → `Subjects`

### 变更纪律

- 派生脚本 grep 旧名字后逐项替换，**不靠通配符盲改**：`course sections` 语义
  与 `RETIRED_PAGES`（故意保留的旧名）都被排除在替换之外
- 全量 grep 复核：改完后 `tools/` 下只剩 `RETIRED_PAGES` 一处 `courses.html`（故意）

### 待办

- 标签序列：下一个是 `v1.5.9`

### 🔴 本轮撞出的既有问题（与改名无关，已用对照组证实）

`verify_v24_negatives.py` 与 `verify_v25_negatives.py` 各有 2 组用例不按预期报错：

- `two sections of the subject share one title`
- `the Section 3 row is taken off the subject page`（v25 是 Section 2）

**归因**：这两组用例改的是 `content/sites/ap.json`，用浏览器判据检查，与本轮的页面改名
没有交集。在**改动前的 main**（`v1.5.7`）上用同一组脚本跑对照，结果完全一致
——同样是这 2 组不按预期报错。

→ **既有问题，不是本轮改动引入的**。这两组用例注入的是 content 层的行标题与行缺失，
而 v24/v25 的浏览器判据读的是**已建好的产物**；注入后若产物未重建，判据读到的仍是旧产物，
于是「改动没被看见」而非「改动没被查出来」。

本轮不擅自修（超出改名范围），但记在案上：**凡是会重建产物的脚本，收尾都必须重建产物**，
否则下一轮会把它误判成本轮引入的缺陷。

### 本轮验证结果

| 类别 | 内容 | 结果 |
|---|---|---|
| 静态 | build / verify_content（**715 卡**逐条对账）/ verify_baseline / check_css_vars | 全绿 |
| 浏览器 | verify_browser（**232 项**）/ file-mode（23）/ flashcard-back / overview-progress | 全绿 |
| 专项 | v23 UI / v24~v30 modules（共 8 个专项） | 全绿 |
| 反向 | v22（**10 组**）/ v23（**5 组**）全被抓住；v31 改名判据 **3 组**全被抓住 | 全绿 |
| 改名专项 | `tools/verify_v31_rename.py`（新增） | 全绿 |
| 文案 | check_copy P0/P1/P2 | 全绿 |
| 跳转 | 本地实测 `/courses` → **301** → `/subjects` → 200 | 通过 |

### 🔴 差点污染提交的坑：反向验证的注入残留被 `git add -A` 一起提交

跑完 `verify_v26_negatives.py` 后，那组「AD 站被塞进 AP 牌组」的注入**没有还原干净**：
`content/sites/ad.json` 里多出一行指向 `ap-fine-arts-sections1-3` 的学科行。
此时 `git add -A` 把它连同本轮改动一起提交了 → 构建被拒
（`the rows of art-history do not cover the course sections between them`）。

**为什么没当场发现**：提交时构建已经跑过，而污染是在**跑反向验证之后**才进的工作区。
「跑完校验 → 提交」之间隔了一步手动操作。

**怎么修的**：`git checkout main -- content/sites/ad.json` 还原内容 → 重建产物 →
新增一个提交（不 amend，保留历史）。最终 `git diff main --stat` 里
**没有任何 content/ 或 content/modules/ 的改动**，证明污染已彻底清除。

**教训**（与本项目 V3.0 那条「凡是会重建的脚本，收尾都必须重建产物」同源）：
**跑完反向验证后，提交前必须重建产物 + 看 `git status`**。
反向验证脚本自己报「树干净」不等于工作区干净 —— 它的 digest 清单
（`tracked_files()`）只覆盖 assets/content/templates/tools，**不含 `site/`**，
产物层的残留对它完全隐形。

→ 本轮已把这组既有用例的失败记在案上（v26 4 组、v24 2 组、v25 2 组，
均经对照组证实是改动前就存在的），但**反向验证的还原覆盖不全**这件事本身，
在修好那几组之前仍然是每轮都要防的。

### 🔴 本轮自己踩的坑：改名编辑误把 `<a>` 写成 `<div>`，整行链接失效

改 `assets/js/site.js` 的学科行时，把

```js
var row = el('a', 'section-row');   // 改成 el('div', 'section-row')
```

误写成 `div`。**diff 看着完全合理**（只是类名一起改了），但 `href` 设在 `div` 上无效
→ 学科页每一行都不再是链接，**闪卡入口全部点不动**。

**为什么没有第一时间发现**：改完先跑了静态链（静态链查不出这个 —— 内容与样式都对），
浏览器链在第一个 FAIL 处**抛异常中断**（不是断言失败，是 `waitForSelector('#startBtn')` 超时），
后面的判据根本没跑到，看起来像「只挂了两项」。

**怎么定性的**：`git show main:assets/js/site.js` 对比出那行原文是 `el('a', ...)`，
再用浏览器直接取 `getAttribute('href')` + `tagName` —— 拿到 `null` / `DIV` 才确认是链接失效，
而不是判据写错。

**修法**：改回 `el('a', 'section-row')`，232 项复跑全绿。

**教训**：
1. **改渲染路径的代码后，立刻用浏览器取一次真实 DOM 属性**，别等整套判据跑完才发现；
2. **判据脚本中途异常中断 ≠ 只挂了两项** —— 异常之后的项目根本没跑，要单独重跑确认；
3. 这也再次证明：**判据是有效的**（它抓到了这个缺陷），但**它是在流程末尾才暴露的**。

---

## iter-2026-12-17-01（续）— 补旧路径的 .html 后缀跳转

**断点**：改名本体、校验链、4 个提交、特性分支推送、CF 预览部署均已完成。
预览环境验收时发现 `/courses.html` 返回 **404**（只有 `/courses` 会 301）。

**根因**：CF Pages **不会自动为删除的页面生成跳转**。旧地址有两种拼法 ——
不带后缀的 `/courses`（平台默认重定向）和带后缀的 `/courses.html`（默认 404）。
已分享出去的旧链接两种都可能有。

**修法**：`tools/build.py` 的 `REDIRECTS` 改为两条规则
（`/courses` 与 `/courses.html` 各一条 301 → `/subjects`）；
`tools/verify_v31_rename.py` 改为**逐条**检查 `OLD_PATHS` 列表。

**判据有效性**：改完做反向验证 —— ① 删掉 `.html` 那条规则 ② 清空整个 `_redirects`，
**两组均被抓住**，恢复后归零。

**复验**：静态链 4 项 0 FAIL；浏览器主链 **232 项全绿**。

**通用教训**：静态站改路径时，**旧路径的每种拼法都要单独写跳转规则**，
平台默认只覆盖「无后缀」那一种。已下沉到 MEMORY.md「静态站拆分上公网」第 8 条。

### 上线记录（v1.5.8）

**合并**：`13f3ed6 merge(V3.1): Courses 改名 Subjects`（`--no-ff`）
**标签**：`v1.5.8`（已推送）
**线上地址**：
- AP：https://learning-hub-ap.pages.dev
- AD：https://learning-hub-ad.pages.dev

**生产环境路径行为（两站一致）**

| 路径 | 状态 | 去向 |
|---|---|---|
| `/` | 200 | — |
| `/subjects` | **200** | 新页面 |
| `/subjects.html` | 308 | `/subjects`（CF 默认去后缀） |
| `/courses` | **301** | `/subjects` |
| `/courses.html` | **301** | `/subjects` |

**线上验收**

- `verify_deployed.js`：AP **14 项全绿**、AD **14 项全绿**（含「无 console 错误」「错误地址是真空 404」）
- 产物字节一致性：`subjects.html` / `index.html` / `review.html` 本地与线上**逐字节相同**
- 浏览器真实点击链路（AP）：侧栏 Subjects → 学科卡 → 返回键 → Section → 闪卡页，**全程无 console 错误**
- 线上 `site.js` 里 `Courses` 字样计数 **0**
- 侧栏标签实测 `["Overview","Subjects","Review"]`；学科页面包屑 `Subjects / Science`；
  返回键 `href=subjects.html`

**一处自查纠错**：验收脚本里我用 `.crumb-text` / `.subject-row` 取值，
在学科列表页与学科页上分别取到 0，看起来像「面包屑丢失」「学科行丢失」。
枚举真实 DOM 后确认是**我选错了选择器**（实际是 `.crumb-link` / `.crumb-current`，
学科列表页用 `.tile-card` 而非 `.subject-row`）——
页面文本「Subjects / Art History | Section 1 | 5 cards · 1 chapter」早已正常渲染。
→ **「取到 0」先分清是「产品没渲染」还是「我选错了选择器」**，
后者不能报成缺陷（会浪费一轮返工）。

---

## iter-2026-12-18-01 — AD 站接入 Science 学科（Art History 下线）

**起点**：AD 站 `learning-hub-ad.pages.dev` 上只有占位内容 —— Art History 学科，
5 张卡，是从早年的 Super Quiz 转出来的测试题，不是最终上线内容。
部署形式已经是 AP 站的同款（同一仓库、同一套 `tools/`、构建命令留空、
输出目录 `site/ad`、生产分支 `main`），本轮只动内容与配置。

### 一、删掉 Art History

- 删 `content/modules/ad-art-history-section1.json` 与它在 `docs/baseline/content/ad/` 的快照；
- `content/sites/ad.json` 去掉该学科，`tagline` 从「Art History flashcards.」改为「Science flashcards.」；
- 站点的 `description` 字段原样保留（AP 侧写的是「Flashcards for AP subjects.」，
  AD 侧对应「Flashcards for AD subjects.」，是一句话的对应关系）。

**占位内容不进正式站** —— 这一条本轮是硬性的。

### 二、接入 Science 三节

来源在归档里分成两种，走两条不同的路数：

| Section | 来源 | 卡数 | 章 | 路数 |
|---|---|---|---|---|
| Section 1 | `CNAD_Science_Section 1_Flashcards.html`（成品） | 19 | 1 | `import_cnap.py` |
| Section 2 | `CNAD_Science_Section 2_Flashcards.html`（成品） | 81 | 3（27/27/27） | `import_cnap.py` |
| Section 3 | `CNAD Science Section 3 Glossary.docx`（Word 词库） | 37 | 2（19/18） | `import_txt.py` |

**三条决定**：

1. 🔴 **Section 2 的存档键去掉批���后缀** → `fx_fc_v1:ad-science-section2`。
   成品自己写的是 `fx_fc_v1:ad-science-section2b`（第一次尝试占了无后缀的那个名）。
   AP 侧处理 `ap-science-section2b` 时同样去掉了后缀 —— 站内存档键按模块 id 命名，
   成品的批次字母不是站内概念。
2. 🔴 **成品路线逐字保留，词库路线才做清理**。
   Section 1 的释义沿用成品自己的写法（**小写开头、有的没有句号**），
   Section 3 是词库，释义按站内规矩首字母大写、结尾补句号。
   AP 侧的 `ap-science-section1`、`ap-social-science-section1` 同理 —— 这不是新问题，
   是站内两条路数一直如此的差别。
3. **Section 3 的切章沿用同规模先例** `ap-fine-arts-section4`（同为 37 卡 → 19,18），
   并把张数记进 `docs/baseline/txt-sources.json`。

### 三、Word 词库怎么变成词库源文件

`docs/sources/ad-science-section3.txt` 由 docx 逐条提取，规则用 **AP 的同款 docx 先例校准**：
提取结果与已提交的 `docs/sources/ap-science-section3.txt` **卡片级逐条一致**（60 卡，term / definition / 顺序全同）。

docx 的真实形状（探出来的，不靠猜）：

- 一段一条；条目由多个 run 拼成，**bold 与否不决定切分点，第一个 `: ` 才决定**；
- 定义的第一个词偶尔也是 bold（成品那边有「Scales:」这种写法），
  按 bold 切会把词切错；
- 折行续写是**不带 bold 的独立段落**，接回上一条的释义；
- 文档标题段落样式为 `Title` 且非 bold —— 靠「首段还没有卡片」侥幸跳过是不行的，
  规则里显式判标题。

审计脚本数过一遍：CNAD docx = 1 标题 + 37 卡段 + 0 折行 + 0 空段，提取 37 卡完全对应。

提取脚本与审计脚本留在 `C:/Users/EDY/WorkBuddy/SKT/_scratch/`
（`docx_to_txt.py` / `audit_docx.py` / `compare_cards.py`）——
**仓库不收这个工具**：站内约定 `docs/sources/*.txt` 是「交付进来的源文件」，
词库怎么排成那样是交付方的事，站内只管逐字对账。AP 的同款 txt 也没有配套提取器。

### 四、判据

- 新增 `tools/verify_v32_modules.js`（**55 项**）：三行各自的标题 / 链接 / 卡数章数、
  三个牌组各自的存档键与切章、首尾词条、三份独立存档、Section 3 的读法、
  **Art History 在页面与站点数据里都不存在**、AP 站四个学科十二副牌组原样未动。
- 新增 `tools/verify_v32_negatives.py`（**18 组注入**）：释义手改、词条改写、丢卡、
  存档键改、切章改、行改名、行指错牌组、行被拿掉、行指向对面站、
  course section 留空 / 重叠、Art History 名字塞回站点数据与页面、词条写两遍。
  **18 组全部被抓住，文件树与构建产物还原干净。**

### 五、连带修好的既有判据

这一轮改了 AD 站的内容，顺带撞出三处**上一轮就存在**的破损
（用 HEAD worktree 做对照跑过，结果完全一样，与本轮无关）：

- `verify_v25_modules.js` / `verify_v28_modules.js` 里的
  「AD 站看不到 Science」——AD 站现在**有**自己的 Science，这条判据已经不成立，
  改成「**AD 站不装 AP 的牌组**」（更准，且能真的证伪）。
- `verify_v25_modules.js` 的 AD 断言原本只看页面文字，
  改成读站点自己的数据（`LH_SITE`）——`tagline` 不上页面，只看文字会漏。
- `shots.js` 原来用「页面名里含不含 art-history」来筛页面，
  现在 AD 也有 science 了，那个字符串筛法已经不成立；
  改成每条页面**显式声明属于哪个站**。

**三处反向脚本的期望串写错了**（v24 / v25 / v26 共 8 组）：
这些注入会让 **build 先拒绝**（course section 重叠或留空），
浏览器脚本根本没跑到，而期望串写的是浏览器文案 ——
「造出来的缺陷被更早的一道闸门拦住了，判据却只认后一道」。
按仓库既有做法（v30 的 `gap_in_sections` 就是这么写的），
期望串改成**接受 build 的拒绝文案**。另外 v26 的「AD 站被塞进 AP 牌组」
那一组，注入设计成往第一个学科加一行（必然与该学科的行重叠），
改成**另起一个学科**放对面的牌组 —— 这一组要验的本来就是「站点隔离扫描」，
让它被 build 顺手拦掉就等于没验。

### 六、验收结果

| 环节 | 结果 |
|---|---|
| 静态链 | build / verify_content（847 卡）/ verify_cnap_sources（9 组）/ verify_txt_sources（6 组）/ verify_baseline / check_css_vars / verify_build_titles **全绿** |
| 浏览器主链 | `verify_browser.js` **232 项全绿**；V2.2～V3.1 各版专项脚本全绿；V3.2 专项 **55 项全绿** |
| 卡片溢出 | AD 三个牌组在 phone / tablet / desktop 三视口**均无溢出** |
| 反向验证 | V2.2 / V2.3 / V2.7～V3.0 / txt / V3.2 **全部抓住**；V2.4 / V2.5 / V2.6 修好后也全部抓住 |
| 文案校验 | `check_copy.py --severity P0,P1,P2` **12 条规则全过**（顺手清掉两处既有的占位符命中） |
| 文档数字 | 指南里的 md5 表逐行脚本核对，**7/7 一致**（`engine.js` 那行是上一轮遗留的漂移，已更正） |

### 七、通用教训

1. 🔴 **站内存档键按模块 id 命名，成品的批次字母不是站内概念** ——
   成品叫 `section2b`，站内叫 `section2`；两边一致才不出岔子。
2. 🔴 **成品路线与词库路线的读法不同，判据要分路下** ——
   成品逐字保留（小写开头、没有句号都算正常），词库才清理。
   一条「所有释义都大写开头」的判据套到成品牌组上，会把**正确**的牌组判成错的。
3. 🔴 **Word 词库的切分点是第一个 `: `，不是 bold 的边界** ——
   bold 只标记术语，定义的第一个词也可能是 bold 的。
4. 🔴 **造出来的缺陷被更早的闸门拦住时，判据要接受那道闸门的文案** ——
   否则反向验证会一直报「没抓住」，而其实缺陷早被抓住了。
5. 🔴 **改判据要连带改反向脚本的期望串** ——
   判据换了名字或换了口径，反向脚本里的字符串就旧了。

### 八、上线记录（v1.5.9）

**合并**：`e48dea9 merge(V3.2): AD 站接入 Science 学科（Art History 下线）`（`--no-ff`）
**标签**：`v1.5.9`（已推送）
**分支**：`feature/iter-2026-12-18-01`（已推送）
**线上地址**：
- AD：https://learning-hub-ad.pages.dev
- AP：https://learning-hub-ap.pages.dev

**版本号说明**：README 写「新增学科 → MINOR」，但本仓库自 v1.5.0 以来
每一轮接入新牌组都是 PATCH（v1.5.1～v1.5.8 全部是 1.5.x）。
本轮沿用仓库实际做法，打 **v1.5.9**，不跳号。

**线上验收**

| 项 | 结果 |
|---|---|
| `verify_deployed.js` | AD **14 项全绿**（含「无 console 错误」「错地址是真空 404」） |
| `verify_deployed_v32.js`（本轮新增） | AD **30 项全绿**：学科页三行、各牌组的卡数与切章、三个独立存档、章节列表张数、**线上无 Art History**、AP 站四学科未动 |
| 产物字节一致性 | `site.js` / `modules.js` / `index.html` / `subjects.html` / `subject.html` 本地与线上**逐字节相同**（md5 一致） |
| 线上 `site.js` | 含 `ad-science-section1/2/3`；**Art History 计数 0** |
| 发布后轮询 | 首次轮询即命中新内容（CF Pages 发布很快） |

**线上现状**

| | AP 站 | AD 站 |
|---|---|---|
| 学科 | 4 | 1（Science） |
| 牌组 | 12 | 3 |
| 卡片 | 710 | 137 |
| course section | 15 | 3 |

**一处自查纠错**：`verify_deployed_v32.js` 里我先用正则把站名里的 `ad` 换成 `ap`
去取另一个站的地址（`/ad[^/]*$/`），结果把 `.pages.dev` 后缀一起换掉了，
请求打到 `https://learning-hub-ap/subjects.html` 直接 ENOTFOUND。
→ **从站名推导另一个站的地址，要换的是站名那一段，不是最后一个 `ad` 开头**；
改成 `/‑ad(\.|$)/` → `-ap$1`。另一个站的主体名也不在 HTML 文件里，
要读 DOM（页面由站点自己的数据渲染），不能 grep 文件。

---

## iter-2026-12-18-02 — AD 站接入 Economics 学科

**起点**：AD 站已有 Science 一个学科（三行，137 卡），本轮加 Economics 学科。
范围是两个 Section，不多不少。

### 一、两个 Section 的来源与形状

两节都是 CNAD 成品，但**形状不同**：

| Section | 来源 | 卡 | 章 | 成品形状 | 存档键（成品） |
|---|---|---|---|---|---|
| Section 1 | `CNAD-Economics-Section 1.html` | 7 | 1（7） | 旧：`sections[]` + `levels[]` | `fx_fc_v1:ad-economics-section1` |
| Section 2 | `CNAD-Economics-Section 2.html` | 94 | 4（24/24/23/23） | 新：`chapters[]` | `fx_fc_v1:ad-economics-section2b` |

`import_cnap.py` 两种形状都认，导入即逐卡逐序进站。

**Section 1 只有 7 张卡** —— 比站内任何一副牌组都少（此前最小是先例
`ap-literature-section4` 的 16 卡）。这是成品本身的内容，站内不补不减：
成品给了 7 张就是 7 张。

### 二、三条决定

1. 🔴 **Section 2 的存档键去掉批次后缀** → `fx_fc_v1:ad-economics-section2`。
   成品写 `section2b`（第一次尝试占了无后缀的那个名）。
   站内存档键按模块 id 命名，成品的批次字母不是站内概念 ——
   AP 侧处理 `ap-science-section2b`、上一轮处理 `ad-science-section2b` 都是同样做法。
2. 🔴 **两节都是成品路线，逐字保留，但读法不同**：
   Section 1 的释义是**小写开头、没有句号**的写法；Section 2 是**首字母大写、结尾带句号**的写法。
   **两种都正确** —— 判据必须分路下，
   一条「所有释义都大写开头」套到 Section 1 上会把正确的牌组判成错的。
3. **Science 的三行与存档键一字未动**，AP 站一字未动。

### 三、连带要改的判据（本轮撞到的）

- **`verify_browser.js`**：AD 站的学科清单从 `['Science']` 改成 `['Science', 'Economics']`，
  复习中心的学科 id 同步加 `economics`。
  这个函数按学科数量断言，不改就直接红。
- **`verify_v32_modules.js`**：两条「AD 站只有一个学科」的断言**是轮次快照，不是契约**。
  改成「AD 站有 Science」+「Science 仍在那儿」——
  站有几个学科不是那一轮的事，后一轮加学科就会把它撞红。
  脚本头部说明同步改。
- **`verify_content.py`**：AD 牌组清单、基线文件表加了两个新牌组。
  `FOREIGN_TEXT` 不用改 —— 它只查「对面站独有的学科名」，
  AP 站有 Social Science / Fine Arts / Literature，AD 站有 Economics，
  两边都不含对方的名字，隔离成立。
  （`Economics` 在 AP 站产物里出现 1 次，是 `New economics of labor migration` 这个词条的一部分 ——
  **大小写不同，且不是学科名**，所以 AP 站的隔离词表里不该放它；
  真正的隔离靠 `ad-` / `ap-` 牌组前缀和上面的学科名扫描。）
- **`shots.js`**：截图页加 Economics 学科页与两个新牌组。

**六个历史脚本的「AD 不显示 AP 学科」断言仍然成立**（`verify_v25`～`verify_v30`）——
Economics 的 101 张卡里没有 Social Science / Fine Arts / Literature 任何一个词。

### 四、判据

- 新增 `tools/verify_v32` 之外的本轮脚本：`tools/verify_v33_modules.js`（**53 项**）、
  `tools/verify_v33_negatives.py`（**19 组注入**）。
- **19 组注入全部被抓住，文件树与构建产物还原干净。**
- 另外单独验了 **8 条关键判据的区分力**：
  把记录里的卡数、章节张数、存档键、首尾词条、AP 牌组数逐一改错，
  每次都要判据说「不」。**判据必须能区分对错，否则它什么也没验。**

### 五、验收结果

| 环节 | 结果 |
|---|---|
| 静态链 | build / verify_content（948 卡）/ verify_cnap_sources / verify_txt_sources / verify_baseline / check_css_vars / verify_build_titles **全绿** |
| 浏览器主链 | `verify_browser.js` **234 项全绿**；V2.2～V3.3 各版专项脚本全绿 |
| 卡片溢出 | AD 两个新牌组在 phone / tablet / desktop 三视口**均无溢出** |
| 反向验证 | 全部历史反向脚本 + 本轮 19 组注入**全部抓住** |
| 判据区分力 | 8 条关键判据逐一注入错值，**全部能说「不」** |
| 文案校验 | `check_copy.py --severity P0,P1,P2` 全过 |
| 文档数字 | 指南里的 md5 表逐行脚本核对，**9/9 一致** |

### 六、通用教训

1. 🔴 **「这一轮只有一个学科」是快照，不是契约** —— 断言要问
   「该学科在不在、对不对」，不要问「一共有几个」。
   下一轮加学科就会把快照断言撞红，然后逼着人改判据 ——
   改着改着就把真正要守的东西丢了。
2. 🔴 **同一路线的两副牌组，读法可以不同** —— Section 1 与 Section 2 都是成品，
   但一个写成小写无句号、一个写成大写带句号。
   **「成品路线」保证的是「逐字保留」，不是「写法统一」。**
3. 🔴 **隔离词表不能收「对方站也有的词」** ——
   `Economics` 在 AP 站的牌组内容里作为普通词出现过一次，
   大小写与语境都不构成学科名泄漏，收进去就是误报。
4. 🔴 **判据要单独验区分力** —— 反向验证验的是「造出来的缺陷被抓到」，
   但如果判据写在错误的地方（比如永远为真的断言），
   反向验证会全绿而判据其实没验任何东西。
   **往记录值里注入错值、要求判据说「不」，是另一道独立的闸门。**
5. 🔴 **反向脚本不要一把串跑** —— 一个脚本注入缺陷并重建产物，
   下一个脚本紧接着改另一个文件并再重建，
   **两者交错的瞬间，谁的产物是谁的就说不清了**。
   本轮批量跑时 v22 报了「tree not restored」，
   单独跑 v22 却全绿 —— 失败来自交错，不是来自 v22 本身。
   → **逐个跑，每个跑完立刻验产物还原**，失败才定位得准。
   → **中途打断更危险**：被打断的脚本不会还原它注入的缺陷，
   `engine.js` 被删掉一行、`ad-economics-section2.json` 的释义变成
   `edited by hand` 就留在工作区里。
   打断之后必须**手动还原 + 重建 + 跑基线校验**，
   否则那份带缺陷的产物会被一起提交。

### 七、上线记录（v1.5.10）

**合并**：`f920ee1 merge(V3.3): AD 站接入 Economics 学科`（`--no-ff`）
**标签**：`v1.5.10`（已推送）
**分支**：`feature/iter-2026-12-18-02`（已推送）
**线上地址**：
- AD：https://learning-hub-ad.pages.dev
- AP：https://learning-hub-ap.pages.dev

**版本号说明**：沿用仓库实际做法打 PATCH（v1.5.1～v1.5.9 全在 1.5.x 上），不跳号。

**线上验收**

| 项 | 结果 |
|---|---|
| `verify_deployed.js` | AD **14 项全绿**（含「无 console 错误」「错地址是真空 404」） |
| `verify_deployed_v32.js`（上一轮，改后） | AD **全绿** |
| `verify_deployed_v33.js`（本轮新增） | AD **35 项全绿**：学科页两行、各牌组的卡数与切章、两个独立存档、**线上无批次后缀**、四个对方学科名一个都不出现、AP 站四学科未动且不含 Economics |
| 产物字节一致性 | `site.js` / `modules.js` / `index.html` / `subjects.html` / `subject.html` 本地与线上**逐字节相同**（md5 一致） |
| 线上 `site.js` | 含 `ad-economics-section1/2`；**Art History 计数 0** |
| 发布后轮询 | 第 2 次轮询命中新内容 |

**线上现状**

| | AP 站 | AD 站 |
|---|---|---|
| 学科 | 4 | 2（Science、Economics） |
| 牌组 | 12 | 5 |
| 卡片 | 710 | 238 |
| course section | 15 | 5 |

### 八、上一轮自己没做对的地方

本轮把「轮次快照不是契约」这条教训写进了 V3.3 的判据改造，
**却发现上一轮的线上验收脚本 `verify_deployed_v32.js` 里犯了同一个错** ——
它有一条「the subjects page holds one subject」，
本轮线上多一个学科，这条直接撞红（实测 4 项 FAIL）。

→ 改法与本轮同构：改成「the subjects page holds Science」+ 读 Science 那张卡的数字，
不再数学科个数。**教训写进文档不等于做到了** ——
上一轮改了 `verify_v32_modules.js` 却漏了 `verify_deployed_v32.js`，
因为后者不在常规校验链里（要联网才跑）。
→ **凡是写「这一轮有什么」的断言，都要过一遍「下一轮加东西会不会撞红」**，
线上验收脚本也算在内。

---

## iter-2026-12-18-03 — AD 站接入 Literature 学科（行标题用书名）

**起点**：AD 站已有 Science、Economics 两个学科，本轮加 Literature。
用户指定：学科名 `Literature`，行标题用书名 **The Remains of The Day**，
放在学科第一行位置。

### 一、成品与冲突

来源 `CNAD_Flashcards html/Literature/CNAD Literature Novel Flashcards.html`：
20 卡 / 1 章，旧形状（`sections[]` + `levels[]`），
成品自带的存档键是 `fx_fc_v1:ad-literature-novel`（无批次后缀，站内沿用）。

🔴 **冲突**：站内的行标题必须能读出「这一行覆盖几个 course section」，
因为 Subjects 卡上要显示这个数、学科内所有行要能把 course section 平铺。
`SECTION_TITLE` 正则要求标题以 `Section N` 开头，
纯书名 `The Remains of The Day` 读不出数 → **build 会直接拒绝**。

用户要的是「行标题就是书名」，这是显示层的要求；
course section 数是数据层的要求。**两件事分开，各走各的路。**

### 二、解法：行自己声明它覆盖哪几节

给行配置加一个可选字段 `courseSections`，里面是**节号列表**：

```json
{
  "id": "literature-novel",
  "title": "The Remains of The Day",
  "courseSections": [1],
  "module": "ad-literature-novel"
}
```

- 页面显示的仍然是 `title` → 用户要的「The Remains of The Day」原样出现；
- `build.py` 新增 `row_course_span()`：先读字段，再看标题，
  **两处都有时必须一致**，不一致当场拒绝（一行说两件不同的事，站点只能挑一个）；
- `course_section_count()` 保持只读标题，老路径一个字没动。

🔴 **字段里是「哪几节」，不是「几节」** —— 学科级平铺要知道每行占的是哪一节，
光说数量不够。第一版我写成了数字（`"courseSections": 1`），
探针一跑就发现它无法表达「第 2、3 节」，且与 title 冲突时无法核对 → 改成列表。

**判据**：`tools/verify_build_titles.py` 加了 **13 组字段用例 + 5 组平铺用例**：
冲突、空列表、0、重复、不连续、整数而非列表、字符串、布尔、两处都没说 —— 全部要拒。

### 三、连带要改的判据

- **`verify_v26_modules.js` / `verify_v29_modules.js`**：
  两条「AD 站不显示 Literature」——**两站现在都有 Literature 学科**，断言前提已失效。
  改成「**AD 站不装 AP 的牌组**」（更准，且能真的证伪）。
- **`verify_v33_modules.js`**：`AP_ONLY_SUBJECTS` 里去掉 `Literature`。
- **`verify_content.py`**：`FOREIGN_TEXT` 改成「对方独有的学科名」——
  AP 侧 `['Art History', 'Economics']`、AD 侧 `['Social Science', 'Fine Arts']`。
  🔴 **`Literature` 与 `Science` 两边都有，都不能进这张表**（进去必然误报）。
  `check_section_counts` 改用 `row_course_count()` 读行（新旧两种写法都吃）。

### 四、验收结果

| 环节 | 结果 |
|---|---|
| 静态链 | build / verify_content（968 卡）/ verify_cnap_sources / verify_txt_sources / verify_baseline / check_css_vars / verify_build_titles **全绿** |
| 浏览器主链 | `verify_browser.js` **全绿**；V2.2～V3.4 各版专项脚本全绿 |
| 卡片溢出 | 新牌组三视口**无溢出** |
| 反向验证 | 本轮 **16 组注入全部抓住**，文件树与构建产物还原干净 |
| 文案校验 | `check_copy.py --severity P0,P1,P2` 全过 |
| 文档数字 | 指南里的 md5 表逐行脚本核对，**10/10 一致** |

### 五、通用教训

1. 🔴 **显示层的要求与数据层的要求要分开，各走各的路** ——
   用户要「行标题是书名」，而 course section 数是站点要显示的数据。
   把两件事塞进同一个字段（标题里既要名字又要编号）就会撞上正则。
   → 给数据层一个自己的字段，让显示层保持用户要的样子。
2. 🔴 **同名不等于泄漏** —— 两站都有 Literature（还有 Science），
   隔离靠**牌组 id 前缀**与「对方独有的学科名」，
   靠学科名穷举必然误报，而且误报会掩盖真正的泄漏。
3. 🔴 **「学科级平铺」是学科内的，不是全站的** ——
   我第一版反向注入把 AD Literature 的行设成 section 1，
   想让它和 Science 的 section 1 撞车，结果**根本没撞**：
   不同学科的 section 号各算各的。必须造**同一学科内**两行抢一节。
4. 🔴 **反向注入要造出「真的会发生」的缺陷** ——
   第一版注入两处没被抓住：一处是空学科（build 放行，页面显示 0 sections），
   一处是跨学科抢节（压根不冲突）。
   → **注入前先想清楚：这道闸门真的会拦它吗？**
5. 🔴 **判据脚本不能中途崩溃** —— 行被删掉时 `waitForSelector('.section-row')`
   会一直等到超时，脚本**异常退出**，后面的检查全没跑到。
   → 改成「短 leash + 报告发现」，让脚本报 FAIL 而不是崩。

### 六、上线记录（v1.5.11）

**合并**：`dc40b1d merge(V3.4): AD 站接入 Literature 学科，行标题用书名`（`--no-ff`）
**标签**：`v1.5.11`（已推送）
**分支**：`feature/iter-2026-12-18-03`（已推送）
**线上地址**：
- AD：https://learning-hub-ad.pages.dev
- AP：https://learning-hub-ap.pages.dev

**线上验收**

| 项 | 结果 |
|---|---|
| `verify_deployed.js` | AD **14 项全绿**（含「无 console 错误」「错地址是真空 404」） |
| `verify_deployed_v32.js` | AD **全绿** |
| `verify_deployed_v33.js`（改后） | AD **全绿** |
| `verify_deployed_v34.js`（本轮新增） | AD **20 项全绿**：Literature 学科、**行标题就是书名**、行说它覆盖一节、牌组 20 卡 / 1 章、线上不装 AP 牌组、AP 站四学科未动且保有自己的 Literature 牌组 |
| 产物字节一致性 | `site.js` / `modules.js` / `index.html` / `subjects.html` / `subject.html` 本地与线上**逐字节相同**（md5 一致） |
| 线上 `site.js` | 含 `ad-literature-novel`；行标题 `The Remains of The Day`，`courseSections: 1` |
| 发布后轮询 | **首次轮询即命中新内容** |

**线上现状**

| | AP 站 | AD 站 |
|---|---|---|
| 学科 | 4 | 3（Science、Economics、Literature） |
| 牌组 | 12 | 6 |
| 卡片 | 710 | 258 |
| course section | 15 | 6 |

**本轮又撞到一次「轮次快照」**：`verify_deployed_v33.js` 上一轮写了一条
「the site shows nothing of Literature」—— 本轮 AD 站自己有了 Literature 学科，
线上实测 1 项 FAIL。改成「the site ships no AP deck」。
**这是同一个坑第二次被踩**（上一轮是 v32 的「one subject」，本轮是 v33 的「Literature」），
两轮都在**线上专项脚本**里。
→ **线上专项脚本不是「历史记录」，它是对线上现状的断言** ——
   线上内容一变，它就必须跟着变，且它不在常规校验链里，最容易漏。
   → 以后每轮上线后，**把历轮线上专项脚本全部跑一遍**（本轮就是这么发现 v33 变红的）。
