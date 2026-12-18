# Learning Hub — 续接上下文

后续会话**先读这一份**，不必重新翻代码。所有事实已于 2026-11-24 与真源逐条核对。

---

## 1. 一句话定位

两个**完全独立**的学习网站（AP / AD），共用一套前端与闪卡引擎，各自独立部署。

站点根目录 `learning-hub-v2/` 就是工作区。

| 站点 | 入口 | 内容 |
|---|---|---|
| AP Learning Hub | `site/ap/index.html` | Science（178 卡）、Social Science（291 卡）、Fine Arts（164 卡）、Literature（77 卡） |
| AD Learning Hub | `site/ad/index.html` | Science（137 卡）、Economics（101 卡）、Literature（20 卡） |

---

## 2. 已拍板的决定（不要再问、不要再改）

1. **不要 AD/AP 选择页** —— 每个站直接开自己的 Overview。
2. **Flashcards 是唯一可见的学习活动** —— Quiz / Matching / MCQ 不显示，也未预留入口。
3. **Super Quiz 已删除** —— AD 原本只有它一个模块，5 道艺术史题已转成闪卡卡片
   （背面 = 正确选项原文，正面 = 题干 + 解析；原题干、四选项、答案下标、解析全在 `source` 字段）。
   （2026-12-18 再修订：这 5 张占位卡已随 Art History 学科一起删除 ——
   AD 站现在是 Science 与 Economics 两个学科，**占位内容不进正式站**。）
4. **侧栏三个并列一级页** —— Overview / Subjects / Review。
5. **四级导航，四级都是独立文档**（不是 hash 路由）：
   `Overview(index.html) → Subjects(subjects.html) → Subject(subject.html?subject=X) → Flashcards(flashcards.html?m=Y)`。
   Section 点击**直接开 Flashcards**，没有活动选择页。
6. **返回控件一律纯图标**（箭头 SVG），不附文字；`aria-label` 留给读屏。
   （2026-11-27 修订：闪卡页的**页面级**返回只有一个箭头；引擎自己的页内
   视图切换按钮改为文字标签 `Start screen` / `Chapters`，
   避免页面上出现两个含义不同的返回箭头。站外页面的返回键仍是纯图标。）
   （2026-12-11 再修订：**引擎的 `Exit` 按钮已从闪卡页模板里删掉** ——
   页面上只剩浮动圆键这一个「返回上一级」入口。圆键在游戏进行中会先弹
   退出确认层（复用引擎的 `#exitMask`，确认后离开这一页），其余视图直接离开；
   开始屏的面包屑改为**纯文本**，不再有链接 —— 面包屑只说明位置，
   下页面只有一个离开的入口。）
   （2026-12-11 三修订：**章节列表的 `Start screen` 键也已删掉** ——
   上一条只删了游戏页右上角的 `Exit`，章节列表左上角还剩引擎自己的
   `levelsBackBtn`（站点层显示为 `Start screen` 文字药丸），与浮动圆键
   位置相邻、做同一件事。现在**闪卡页任何视图都只有浮动圆键一个返回控件**；
   引擎自己的按钮只剩结算页的 `Chapters`（页内视图切换，位于底部动作区）。
   → 结论按视图查，别按整页查：**返回控件的个数是「每个视图」一个，
   不是「每页」一个**。）
   （2026-12-11 四修订：**圆键在游戏中确认离开后，回闪卡页内的章节列表，
   不再跳到学科页** —— 上一条写的「确认后离开这一页」是错的：引擎的
   `confirmExit()` 原生就是「存进度 + 回章节列表」，上一轮给它加了
   `after` 回调把它改成跳学科页，于是 Leave 越过了章节列表这一级。
   弹层文案写着「进度会保存，之后可以继续」，对应的落点正是章节列表上
   带 `Resume` 标记的那一章。→ **离开的落点按「页内层级」算，
   不是按「页面上级」算**：轮次 → 章节列表；再按一次圆键才离开这一页。
   引擎的 `openExitDialog` 已恢复成上游形态（不接受回调）。）
7. **Review 是独立路径**（2026-11-26 重构）：
8. **卡面朝向：两条路径不同向**（2026-11-26 定稿）——
   闪卡页**保持原样**（正面释义、背面术语，引擎字节未动）；
   复习轮次按迭代文档 §4.4 走（正面术语、`Reveal answer` 后出释义）。
   `Review(review.html) → Subject → Section → Review list → Review session(review-session.html)`。
   闪卡页里**不再有复习清单**，两条路径共用术语数据但互不嵌套。
9. **红点模型 = 已报告标记签名**（2026-11-27 定稿）——
   存档 `lh_notify_v1:<siteId>`，值 `{v, reported:{<termKey>: "<state>@<ts>"}}`。
   读过的消息记下当时的签名；引擎重新标记同一术语 → `ts` 变 → 签名变 → 红点重现。
   与复习状态机解耦，不再共用「未读集合」。
10. **Overview 进度口径 = 卡片级**（2026-11-27 定稿）——
   引擎的完成判定是章节级 `store.cleared`（一章全部答「I know」才 cleared，
   记录里带 `known` 数）。站点据此派生卡片级完成数，读引擎自己写的存档，
   不新建数据源、不改状态体系。Performance 是唯一进度面板，整体在上、
   学科细分在下，独立「Cards by subject」面板已删除。
11. **复习清单分两栏，已复习的词永远留在页面上**（2026-12-11 定稿）——
   章节清单按「有没有被复习过」分两栏：
   **Not yet reviewed**（引擎标记过、还没在轮次里答过）与
   **Reviewed**（答过的词，含已掌握的）。
   每个词带一枚标签写明状态：`To review` / `Reviewed · Mastered` /
   `Reviewed · Needs practice` / `Reviewed · Still learning`。
   - **复习完一轮后章节列表不能消失**：学科页永远显示章节行；
     待复习数为 0 时给「All reviewed」提示，而不是把整块列表换成空状态。
   - 答对一次（`Got it`）即判掌握；记录里存 `masteredAt`，
     之后即使被引擎重新标记、或复习时答错，也仍留在 Reviewed 栏里。
   - 本轮内刚答错又答对的词不算掌握，等下一轮。
   - 计数口径：**学科 Tab 与章节行的数字 = 清单里的词数**；
     `Start review` 按钮上的数字 = 这一轮要问的词数。两者不是一回事。
12. **闪卡开始屏只有标题，没有路径行**（2026-12-11 定稿）——
    「Flashcards」大标题上方不再有 `Subjects / Science / Section 1` 这行小字。
    - 理由：那行字只说明位置，而页面上唯一的离开入口是左上角浮动圆键；
      标题上方留一行路径，会让人以为那才是「自己在哪」的提示。
    - **这行字是站点层加的，不是游戏资产带的**：上游 skill 模板
      （`templates/base_levels.html`）的欢迎视图里只有标题与一行学科名占位，
      没有面包屑节点。删掉 `templates/flashcards.html` 的 `#gameCrumbs`
      与 `assets/js/player.js` 里填它的代码即可，
      **后续导入的新闪卡不会自带这一行**（模板与 player.js 都是站点层的共用文件）。
    - `theme-flashcards.css` 里的 `.crumbs-game` 规则同步删掉（已成死代码）。
13. **界面不写多余的解释文字，入口就是整个胶囊**（2026-12-14 定稿）——
    - **学科卡只留学科名 + 数字**（`1 section · 39 cards · 0 cleared`），
      不再显示描述学科特征的句子（如「Animal behaviour, ecology and classification.」）。
      名字已经说了这是什么，数字说了有多少，这两样之外的话都是重复。
    - **入口控件就是那张胶囊本身**：学科卡、概览的学科行、学科页的章节行、
      复习中心的行，全部是 `<a>`，**不再有独立的箭头按钮**，
      也没有行尾的装饰箭头 —— 要瞄准一个小圆圈才能点开正在读的那一行，
      是多余的力气。
    - **这条规则对今后的设计同样成立**：新增界面默认遵守，
      不用再逐次问「要不要加一句说明」。
    - 判据：`tools/verify_v23_ui.js`（正向 32 项）、
      `tools/verify_v23_negatives.py`（反向 5 组缺陷注入）。
14. **成品闪卡从 CNAP 归档接入，站内设计说了算**（2026-12-14 定稿）——
    归档位置：桌面 `产品侧/学术备战支持/闪卡html/`（`AP_Flashcards/` 与 `AD_Flashcards/`）。
    - **接入 = 一次重塑，不是一次重写**：从成品的 `const GAME` 块取卡，
      转成站内模块形状（`sections[].levels[].cards[]`），
      **卡片内容逐字不动，顺序不动**。成品的样式、脚本、提示语一律不带进站——
      站内的界面与引擎说了算。
    - **模块 id = `ap-<学科slug>-section<N>`**，
      `storeKey = fx_fc_v1:<模块 id>`（成品的 key 可能带 `cnap-` 前缀与批次字母，
      **接站时一律换成站内命名**；站内没有 CNAP 这个概念，标题里也不留这个前缀）。
    - **章节切分照成品原样保留**：成品按 20–30 张/章切好了，站内不重排
      （引擎启动时会把章节改写成 `chapter1`、`chapter2`…，那是存档键，改了会让学生进度失联）。
    - **章节数是契约的一部分**：`verify_content.py` 现在拿基线比对
      **每章张数**，只比对卡数是不够的。
    - **来源要登记**：`docs/baseline/cnap-sources.json` 写明每个模块是从哪份成品来的，
      `verify_cnap_sources.py` 据此逐卡核对。**没有这张登记表，
      「把卡改名」就能绕过检查** —— 模块一旦对不上成品，必须 FAIL 而不是「找不到对应」。
    - 工具：`tools/import_cnap.py`（成品 → 站内模块）、
      `tools/register_module.py`（模块 → 导航登记）。
15. **已经在站上的牌组，接成品时一个字都不动**（2026-12-14 定稿）——
    接一份成品之前，先拿它与站内同名模块**逐卡比对**：
    - **完全一致 → 站内那份不动**。学生在这门课的进度挂在存档 key 与章节切分上，
      重新导入等于换掉存档的地址。Science Section 1 就是这样处理的
      （39/39 逐卡一致，站内文件零改动）。
    - **不一致 → 先停下报告**，把差异摆出来让人拍板，不自动覆盖。
    - 判据：`tools/verify_v25_modules.js` 有一条专门盯住
      「已在站上的牌组是否还从同一个词开始」。
16. **一份成品装多个 course section 时，站内只给一个入口**（2026-12-15 定稿）——
    FineArts 与 Literature 的 CNAP 成品各自把 Sections 1-3 合在一个文件里，
    站内就做成**一个 module、一行导航、一个存档键**：
    - **入口是一个**：学科页上就一行「Sections 1-3」，点进去是那副牌组。
      拆成三行 = 三个入口 = 三份存档，等于把一个成品说成三个。
    - **章节照成品的章来**：成品的 3 章就是站内的 3 章（`chapter1..3`），
      每章各自记完成进度 —— 引擎的进度本来就是按章记的，
      一个牌组三章，站内就显示「3 chapters」，学到哪一章记到哪一章。
    - **站内显示的 section 数 = course section 数，不是行数**：
      这个数字从**行标题**读出来（`Sections 1-3` → 3，`Section 1` → 1），
      所以「Subjects 卡上的 3 sections」与「学科页那行的 Sections 1-3」
      是同一件事读两遍，不可能互相矛盾。
      - 推导在 `tools/build.py` 的 `course_section_count()`；
        构建时会**拒绝说不出几个 course section 的行标题**。
      - 🔴 **每行只带一个 course section**（2026-12-17 验收改）：
        课程里的 Section 4 与 Section 5 是**两个独立的 Section**，
        因此各占一行、各有一个牌组、各有一个存档键。
        合并成一行 `Sections 4-5` 等于让一行代表两段没人称作一段的课 ——
        **验收不通过，已拆开**。
      - 🔴 **行标题只写 section 编号，不加自己编的名字**（2026-12-17 验收改）：
        首版擅自给两行加了括号里的课程名
        （`Section 4 (Global Currents)` / `Section 5 (Journeys of Hope)`），
        **验收不通过，已删掉**。站内 13 个牌组的 `subjectLine`
        一律是 `AP <学科> Section <N>`，没有例外。
        → **没有用户明确要求，不得自行添加显示名**。
          用户给的源文件里有名字（`Section 4 Global Currents`），
          那是源文件逐字存档的一部分，**站内不把它当标题显示**。
      - 🔴 **行也可以用字段声明它覆盖哪几节**（2026-12-18 V3.4 加）：
        行标题写的是**名字而不是编号**时（用户点名要的，
        如 AD Literature 的 `The Remains of The Day`），
        编号由行自己的 `courseSections` 字段说（`"courseSections": [1]`）。
        两种说法**同时出现时必须一致**，不一致当场拒绝 ——
        一行说两件不同的事，站点只能挑一个。
        → `build.py` 的 `row_course_span()` 读两处，
          `course_section_count()` 只读标题（老路径不变）。
        → **字段里的节号是「哪几节」，不是「几节」** ——
          学科级平铺要知道每行占的是哪一节，光说数量不够。
        → 判据：`tools/verify_build_titles.py`（字段用例 13 组 + 平铺 5 组）。
      - 🔴 **改由学科级约束接管**（2026-12-17 加）：
        一个学科的所有行合起来必须**把 course section 1..N 覆盖齐、
        且不重不漏**（`build.py` 的 `subject_sections()`）。
        漏一节（`Sections 1-3` + `Section 5`）或两行抢一节
        （`Sections 1-3` + `Section 4` + `Section 4`）都会让构建拒绝 ——
        重复计数会让站内显示的 section 数比真实的少或多。
      - 站点层用 `assets/js/site.js` 的 `courseSections(subject)` 求和。
      - 判据：`tools/verify_content.py`（行标题与产物里的数字一致 +
        站点层没有退回按行数数）、`tools/verify_v26_modules.js`（卡面数字与行标题一致）、
        `tools/verify_build_titles.py`（标题规则 + 学科级覆盖，两层各一组用例）。
    - 🔴 **牌组自称的 course section 与行标题要互相核对**（2026-12-17 加）：
      txt 牌组的模块带 `courseSections`（从源文件标题行读出来的），
      行标题说的是同一件事的另一种说法 —— 构建阶段核对两者一致，
      一处改了另一处没改，当场拒绝。
    - ⚠️ **不要为了让数据「更真」把牌组内部拆成 3 个 section**：
      引擎在 `GAME.sections.length > 1` 时会显示分组标题，
      于是每组只有一个按钮，还多一行「SECTION 1 / chapter1」的重复说明 ——
      既是多余的解释文字（违 V2.3），又把一行三个按钮的版式拉散。
      实测过，不采用。
17. **词库可以直接从 txt 接入，不必先做成 HTML 成品**（2026-12-15 定稿）——
    上一条说的是「成品怎么进站」。这一条说的是**没成品时怎么进站**：
    - **源文件逐字保留**：txt 原样存进 `docs/sources/<模块 id>.txt`，
      一行一个「Term: definition」，包括源文里的换行与标点原样。
      站内模块是它的重塑，不是重写。
    - **只做四项排版清理，一字不改**：① 释义跨行时接回一行
      （词表会折行，卡片只有一行）；② 去掉释义开头遗留的分隔破折号；
      ③ 释义首字母大写、句末补句号 —— 全站卡片都这么读；
      ④ 词条尾部方括号里的标记（如 `[infected]`）是清单作者留的批注，
      不是词条的一部分 —— 站内 606 个词条无一带方括号，
      让学生在卡面上撞见一个看不懂的括号没有意义。
      实测 67 条里动了 5 条，其余 62 条一字未动。
    - 🔴 **一份词库只带一个 course section**（2026-12-17 验收改）：
      课程里的 Section 4 与 Section 5 是**两个独立的 Section**，
      因此各带一份源文件、各成一个牌组、各有各的存档键。
      源文件里用标题行声明它带的是哪一节
      （`Section 4 Global Currents`），导入器读这个标题、
      记进模块的 `courseSections`。
      → **标题行里的名字只用于识别是哪一节，不进站内显示**：
        源文件逐字保留，站内标题只写 `Section 4`。
      → **导入器拒绝一份说了两节的词库**，要求拆成两个文件分别导入：
        合并成一个牌组等于让一行代表两段没人称作一段的课
        （首版这么做过，验收不通过）。
      - 🔴 **标题行不能与续行混淆**：判据是「上一张卡的释义已完句」
        且「section 号递增」，两个条件缺一不可。
      - 章切分不得跨 course section（一份源文件只有一节，
        这条在拆分后自然成立，但判据留着）。
    - **章节切分是决定，写进登记**：txt 没有章节结构，
      切分由 `--chapter-sizes` 指定，并记在 `docs/baseline/txt-sources.json`，
      校验脚本据此复核。**章节数是存档契约的一部分**（引擎按
      `chapter1..N` 记进度），改切分 = 改存档地址。
    - **来源必须登记**：没有登记表，「把卡改名」就能绕过检查。
      `tools/verify_txt_sources.py` 拿站内模块与源 txt 逐卡核对，
      源文件缺失 = FAIL（不是「找不到对应」）。
    - 工具：`tools/import_txt.py`（txt → 站内模块）、
      `tools/verify_txt_sources.py`（逐卡核对）、
      `tools/verify_txt_negatives.py`（反向验证 6 组）。
    - 与 CNAP 路径**互不影响**：txt 牌组不进 `cnap-sources.json`，
      CNAP 牌组不进 `txt-sources.json`，两张表各管一路。

---

## 3. 架构约束

```
content/     唯一真源：sites/*.json（站点配置）+ modules/*.json（题库）
assets/      共享前端：css/ + js/（engine.js 是游戏资产，改动须重算 sha256 并写进基线 history）
templates/   页面模板
tools/       构建与校验脚本
      ↓ python tools/build.py
site/ap/      自包含部署单元（独立上传）
site/ad/      自包含部署单元（独立上传）
```

**复习中心的三层职责**：

| 文件 | 职责 |
|---|---|
| `assets/js/review-store.js` | 复习状态的唯一读写入口：折叠旧存档、状态映射、持久化 |
| `assets/js/review.js` | Review 中心页面：路由、学科 Tab、Section 列表、复习清单 |
| `assets/js/review-session.js` | 复习轮次：队列、翻面、结果反馈、完成页 |

`site.js` 把外壳（侧栏、面包屑、返回键）通过 `window.LH_SHELL` 交给复习中心复用，
所以两个页面长得一样，但路由各自独立。

**为什么 JSON 编译成同步 `<script src>` 而不是 `fetch()`**：
引擎在执行时同步读 `window.AP_MODULES`，改成 fetch 会改变绑定时机，
导致学生已有存档失联，且 `file://` 下 fetch 被 CORS 拦。

**为什么引擎原则上不改**：引擎与闪卡样式由游戏生成技能产出，整合层不得改动。
sha256 基线在 `tools/game-baseline.json`，校验脚本会逐份比对；
真要改（上游技能本身已修好的问题，例如续学导航栈），就重算摘要，
并在基线 `history` 里写清改了什么、为什么 —— 2026-12-11 那次就是这么做的。

---

## 4. 内容与存档契约（🔴 改了就是让学生的进度失联）

| 牌组 | storeKey | 卡片 | 章节 | 来源 |
|---|---|---|---|---|
| AP Science | `fx_fc_v1:ap-science-section1` | 39 | 2 | CNAP 成品 |
| AP Science | `fx_fc_v1:ap-science-section2` | 79 | 3 | CNAP 成品 |
| AP Science | `fx_fc_v1:ap-science-section3` | 60 | 4 | **txt 词库**（2026-12-16） |
| AP Social Science | `fx_fc_v1:ap-social-science-section1` | 84 | 4 | CNAP 成品 |
| AP Social Science | `fx_fc_v1:ap-social-science-section2` | 63 | 3 | CNAP 成品 |
| AP Social Science | `fx_fc_v1:ap-social-science-section3` | 77 | 3 | CNAP 成品 |
| AP Social Science | `fx_fc_v1:ap-social-science-section4` | 67 | 4 | **txt 词库**（2026-12-15） |
| AP Fine Arts | `fx_fc_v1:ap-fine-arts-sections1-3` | 71 | 3 | CNAP 成品（Sections 1-3 合体） |
| AP Fine Arts | `fx_fc_v1:ap-fine-arts-section4` | 37 | 2 | **txt 词库**（2026-12-17） |
| AP Fine Arts | `fx_fc_v1:ap-fine-arts-section5` | 56 | 3 | **txt 词库**（2026-12-17） |
| AP Literature | `fx_fc_v1:ap-literature-sections1-3` | 61 | 3 | CNAP 成品（Sections 1-3 合体） |
| AP Literature | `fx_fc_v1:ap-literature-section4` | 16 | 2 | **txt 词库**（2026-12-16） |
| AD Science | `fx_fc_v1:ad-science-section1` | 19 | 1 | CNAD 成品（2026-12-18） |
| AD Science | `fx_fc_v1:ad-science-section2` | 81 | 3 | CNAD 成品（2026-12-18） |
| AD Science | `fx_fc_v1:ad-science-section3` | 37 | 2 | **txt 词库**（2026-12-18） |
| AD Economics | `fx_fc_v1:ad-economics-section1` | 7 | 1 | CNAD 成品（2026-12-18） |
| AD Economics | `fx_fc_v1:ad-economics-section2` | 94 | 4 | CNAD 成品（2026-12-18） |
| AD Literature | `fx_fc_v1:ad-literature-novel` | 20 | 1 | CNAD 成品（2026-12-18） |

- 合计 **968 张卡**（AP 站 710 + AD 站 258）。
- ⚠️ **AD 站现在有 Science、Economics、Literature 三个学科、六行**（2026-12-18）：
  - Science 三行：`Section 1`（CNAD 成品，19 卡 / 1 章）、
    `Section 2`（CNAD 成品，81 卡 / 3 章）、
    `Section 3`（txt 词库，37 卡 / 2 章）。
  - Economics 两行：`Section 1`（CNAD 成品，7 卡 / 1 章）、
    `Section 2`（CNAD 成品，94 卡 / 4 章）。
  - Literature 一行：`The Remains of The Day`（CNAD 成品，20 卡 / 1 章）。
  🔴 **Art History 学科已删除**（5 张占位卡，不是最终上线内容）。
  🔴 **CNAD 成品路线的牌组逐字保留**，包括成品自带的「释义小写开头、没有句号」
  写法 —— 站内的 AP Science Section 1 同样如此，**只有 txt 词库路线才做大小写与句号清理**。
  🔴 **Economics 两节都是成品路线，但读法不同** —— Section 1 是小写开头没有句号的写法，
  Section 2 是首字母大写结尾带句号的写法。**两种都正确**，
  判据必须分路下，否则会把其中一节判成错的。
  🔴 **CNAD Section 2 成品的存档键带批次后缀 `section2b`，站内去掉了它**
  （`fx_fc_v1:ad-science-section2`、`fx_fc_v1:ad-economics-section2`）
  —— 与 AP 侧处理 `ap-science-section2b` 的做法一致。
  🔴 Section 3 的词库切法沿用站内同规模先例 `ap-fine-arts-section4`（同为 37 卡 → 19,18）。
- ⚠️ **两站现在都有 Literature 学科**（2026-12-18 V3.4）——
  AP 的 Literature 是文学概念（Sections 1-3 + Section 4），
  AD 的 Literature 是小说《The Remains of The Day》，**内容完全不同**。
  🔴 **同名不等于泄漏** —— 隔离靠**牌组 id 前缀**（`ap-` / `ad-`）与
  「对方独有的学科名」两条，不靠学科名穷举。
  → `verify_content.py` 的 `FOREIGN_TEXT` 现在是
  AP 侧 `['Art History', 'Economics']`、AD 侧 `['Social Science', 'Fine Arts']`，
  **`Literature` 两边都有，不能进这张表**（进去必然误报）。
  → 同理 `Science` 也不在表里（两站都有）。
  🔴 **AD 的 Literature 那一行标题写的是书名，不是编号**
  （`The Remains of The Day`）—— 用户点名要的，节号由行自己的
  `courseSections` 字段说。详见上文「行也可以用字段声明它覆盖哪几节」。
- ⚠️ **Literature 现在有两行、两副牌组**：`Sections 1-3`（CNAP 成品，合体一行）
  与 `Section 4`（txt 词库，独立一行）。
  成品是一份文件装三个 course section，txt 词库没有这个结构 ——
  **两种来源不合并，各存各的存档键**。合并就得改 storeKey，
  已用过的学生会进度失联（§2 第 15 条）。
- ⚠️ **Fine Arts 现在有三行、三副牌组**（2026-12-17）：
  `Sections 1-3`（CNAP 成品，合体一行）、
  `Section 4`（txt 词库，37 卡 / 2 章）、
  `Section 5`（txt 词库，56 卡 / 3 章）。
  🔴 **Section 4 与 Section 5 是两个独立的 Section，各占一行** ——
  首版把它们合成了 `Sections 4-5` 一行 93 卡，**验收不通过，已拆开**。
  🔴 **行标题只写编号** —— 首版擅自加的括号名（`Global Currents` /
  `Journeys of Hope`）**验收不通过，已删掉**；源文件里那两行仍逐字保留。
  拆分只动这两个新牌组，成品 `ap-fine-arts-sections1-3` 一个字没动。
  拆分只动这两个新牌组，成品 `ap-fine-arts-sections1-3` 一个字没动。
  三个存档键各不相同，学生各科各记各的进度。
  Subjects 卡上的 Fine Arts 显示 **5 个 course section**（3+1+1），
  因为站点层是现算的，从没写死过数字。
- 章节编号**全局按牌组顺序** `chapter1`、`chapter2`……，**不是** `2.1` / `2.2`。
- 三个 storeKey 与 v2 逐字符相同 → v2 时期学生的复习进度直接可用。

**卡面朝向**（2026-11-26 定稿）：**闪卡不动，复习按 §4.4 单独做。**

| | 正面 | 背面 / 揭晓 |
|---|---|---|
| 闪卡页 | 释义 `definition` | 术语 `term`（翻面才看到） |
| 复习轮次 | 术语 `term` | 释义 `definition`（`Reveal answer` 后） |

- 闪卡页保持产品原样：卡面朝向**未动**（`TERM_FRONT` 常量与 `body.term-front`
  覆盖块都已不存在，2026-11-26 的朝向试验已整体回滚）。
  `theme-flashcards.css` 2026-12-11 只改了面包屑配色与注释；
  `engine.js` 2026-12-11 补了续学导航栈（上游技能同源实现），
  摘要由 `59d1293e…` 变为 `d8d5bebd…`，改动逐条记在基线 `history` 里。
- 复习轮次不依赖引擎朝向：它读 `review-store.js` 的 `definition(term)`，
  自己决定「正面术语、揭晓释义」，与闪卡页各自独立。
- ⚠️ 两条路径**方向相反**，改一侧不会影响另一侧，但也不要指望它们一起变。
  两条断言各自对照题库数据校验（正面必须等于某张卡的 definition、翻转后必须等于同一张卡的 term），
  互不遮蔽。

**复习存档（新增，2026-11-26）**：

| 键 | 内容 | 写入方 |
|---|---|---|
| `fx_fc_v1:<module>` 的 `review` 字段 | 学习时标记「不知道 / 不确定」的术语 | 闪卡引擎 |
| `fx_fc_v1:<module>` 的 `mastered` 字段 | 旧版「已掌握」记录 | 旧版复习清单（引擎仍读写，不再新增） |
| `lh_review_v1:<site>` | 复习中心的状态主体：`{v, terms:{…}}` | `review-store.js` |

- 术语主键 = `subjectId|sectionId|term`，**不只用术语文本**。
- `lh_review_v1:<site>` 是**复制**旧记录，不是搬家：旧存档一个字节都不改。
- 旧记录折叠进新存档时按时间戳裁决：旧的翻不动新的，新的覆盖旧的。
- 术语内容与复习状态分开存放 → 改题库不会动到学习记录。

---

## 5. 路由与链接

| 页面 | 文件 | 关键参数 |
|---|---|---|
| Overview | `index.html` | — |
| Subjects | `subjects.html` | — |
| Subject | `subject.html` | `?subject=<subject-id>` |
| Review 学科入口 | `review.html` | `?subject=<subject-id>`（可空） |
| Review 清单 | `review.html` | `?subject=<id>&section=<id>` |
| Review Session | `review-session.html` | `?subject=<id>&section=<id>[&term=<术语>]` |
| Flashcards | `flashcards.html` | `?m=<module-id>` |
| 404 | `404.html` | — |

**层级与返回路径**：

| 页面 | 返回键 | 面包屑 | 侧栏选中 |
|---|---|---|---|
| Overview | 无 | 空 | Overview |
| **Subjects** | **无** | **空** | Subjects |
| Subject | → Subjects | `Subjects / <学科>` | Subjects |
| Review 学科入口 | → Overview | 空 | Review |
| Review 清单 | → 该学科的 Review 页 | `Review / <学科>` | Review |
| Review Session | → 该 Section 的 Review 清单 | —（独立版面） | — |
| Flashcards | ← 学科页（浮动的圆键；游戏中先弹确认层） | `Subjects / <学科> / <章节>`（纯文本，不可点） | — |

Subjects 是它自己这一块的顶层，**没有返回 Overview 的路径** —— 只能靠侧栏离开。

**Review 的位置就是 URL**：`review.html` 的三态由查询参数唯一决定
（无参 / `?subject=` / `?subject=&section=`），没有互相独立的布尔开关。
学科 Tab 与 Section 行都是真链接（`href` 就是目标 URL），
点下去走 `history.pushState`，所以浏览器前进 / 后退走的路径与页内返回键一致；
`pushState` 不可用时退回整页跳转，行为不变。

---

## 6. 视觉系统

| 令牌 | 值 | 用途 |
|---|---|---|
| `--brand` | `#006674` | 主色（青） |
| `--canvas` | `#EAF4FA` | 页面浅蓝底 |
| `--surface` | `#FFFFFF` | 卡片白底 |
| `--line` | `#D5E6EF` | 描边 |

断点：外壳 `shell.css` 用 `1080px` / `860px` / `560px`；
游戏页主题 `theme-flashcards.css` 另用 `760px`。
桌面 1440 / 平板 820 / 手机 390 三档已验收。

游戏页不加载 `tokens.css`，`theme-flashcards.css` 里自带一份 `:root` 变量。
**改主题时必须同步两处**，否则变量解析为空 → 元素静默消失（控制台零报错）。

---

## 7. 校验命令

```bash
PY=C:/Users/EDY/.workbuddy/binaries/python/versions/3.13.12/python.exe
export NODE_PATH=C:/Users/EDY/.workbuddy/binaries/node/workspace/node_modules

"$PY" tools/build.py                       # 构建两个站
"$PY" tools/build.py ap                    # 只构建 AP（AD 产物逐字节不变）
"$PY" tools/verify_content.py              # 968 卡逐条对账 + 章节切分 + 站点隔离 + section 数口径
"$PY" tools/verify_baseline.py             # 游戏资产 sha256
"$PY" tools/check_css_vars.py              # CSS 变量全部可解析
"$PY" tools/verify_cnap_sources.py         # 站内模块与 CNAP 成品逐卡一致
"$PY" tools/verify_txt_sources.py          # 站内模块与源 txt 逐卡一致 + course section 对得上
"$PY" tools/verify_build_titles.py         # 行标题规则（章节数读取 + 括号标注 + 学科级不重不漏）
"$PY" "C:/Users/EDY/.workbuddy/skills/stop-waffling-skills/scripts/check_copy.py" . --severity P0,P1,P2
node tools/verify_browser.js               # 浏览器实测（232 项）
node tools/verify_v22_interactions.js      # V2.2 三项需求专项
node tools/verify_v23_ui.js                # V2.3 界面简化专项（32 项）
node tools/verify_v24_modules.js           # V2.4 多章节接入专项（30 项）
node tools/verify_v25_modules.js           # V2.5 Science 接入专项（24 项）
node tools/verify_v26_modules.js           # V2.6 Fine Arts / Literature 接入专项（37 项）
node tools/verify_v27_modules.js           # V2.7 Social Science Section 4（txt 接入）专项（19 项）
node tools/verify_v28_modules.js           # V2.8 Science Section 3（txt 接入）专项（19 项）
node tools/verify_v29_modules.js           # V2.9 Literature Section 4（txt 接入）专项（26 项）
node tools/verify_v30_modules.js           # V3.0 Fine Arts Sections 4/5（两个独立牌组）专项（46 项）
"$PY" tools/verify_v23_negatives.py        # V2.3 反向验证（5 组缺陷注入必须被抓）
"$PY" tools/verify_v24_negatives.py        # V2.4 反向验证（10 组缺陷注入必须被抓）
"$PY" tools/verify_v25_negatives.py        # V2.5 反向验证（14 组缺陷注入必须被抓）
"$PY" tools/verify_v26_negatives.py        # V2.6 反向验证（15 组缺陷注入必须被抓）
"$PY" tools/verify_v27_negatives.py        # V2.7 反向验证（10 组缺陷注入必须被抓）
"$PY" tools/verify_v28_negatives.py        # V2.8 反向验证（10 组缺陷注入必须被抓）
"$PY" tools/verify_v29_negatives.py        # V2.9 反向验证（14 组缺陷注入必须被抓）
"$PY" tools/verify_v30_negatives.py        # V3.0 反向验证（23 组缺陷注入必须被抓）
"$PY" tools/verify_txt_negatives.py        # txt 来源反向验证（6 组缺陷注入必须被抓）
node tools/verify_file_mode.js             # file:// 双击打开（23 项）
node tools/verify_card_overflow.js <module-id>  # 卡面溢出实测（桌面/平板/手机三档）
node tools/shots.js                        # 截图 → shots/
```

Chromium 路径：`C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe`

**基线定位**：`verify_content.py` 与 `verify_baseline.py` 自动搜索基线目录，
找不到时可显式指定：

```bash
"$PY" tools/verify_content.py --baseline "C:/Users/EDY/Desktop/产品侧/学术备战支持/测试demo/iterations/iter-01/_baseline/learning-hub-v2"
```

---

## 8. 踩过的坑（已沉淀为判据，别重复踩）

1. **CSS 变量缺失 = 元素静默消失** —— 游戏页不加载 tokens.css 时，
   `var(--brand)` 解析为空 → 按钮白字白底不可见，控制台零报错。
   → `check_css_vars.py` 拦截。
2. **`pagehide` 存滚动位置存到的是错误值** —— 卸载时浏览器已重置 scrollY。
   → 改在链接被跟随的瞬间（click）捕获。
3. **Chromium 原生滚动恢复会掩盖自实现失效** —— 关掉 `restoreScroll` 判据仍通过。
   → 站点代码设 `history.scrollRestoration = 'manual'`。
4. **判据写 `before === 0 ||` 短路 = 永真** —— 页面不滚动时恒为 0。
   → 判据必须先证明前置条件成立。
5. **两个返回键物理遮挡** —— Playwright 报 "intercepts pointer events"，肉眼截图看不出。
   → 用 `elementFromPoint` 命中自身来判定。
6. **引擎视图交叉淡入未结束就做命中测试会测错图层** —— 判据有顺序依赖。
   → 等视图激活后再测。
7. **`opacity:0` 的层仍会出现在截图里** —— 引擎淡出视图后残影可见。
   → 主题层加 `.view:not(.active){visibility:hidden}`。
8. **面包屑分隔符与链接同色 = 视觉上消失** —— 用中间色 + 明确间距。
9. **文案校验器不扫 `dist/`**（`DEFAULT_EXCLUDE` 含 `dist/**`，改 toml 也无效）。
   → 模板被扫 = 产物文案被扫；产物是模板编译出来的。
10. **同一份存档不能有两个写者** —— `player.js` 曾自己写 `store.progress`，
    它写的记录没有 trail，把引擎写的导航栈冲掉 → Resume 后「返回上一张」仍失效。
    → 进度只由引擎写，页面外壳调用引擎的 `saveProgress`。
11. **续学的导航栈必须入档** —— 不存 trail，Resume 后栈里只有一条，
    `prevBtn` 恒 disabled，看起来像「点了没反应」。
    → `saveProgress` 写 `packTrail(trail)`，`restoreProgress` 读回并把末条改写成当前状态。
12. **快照不清理 = 轮次 id 复用** —— 复习轮次结束后 `lh-session:` 快照没清，
    下一轮沿用同一个 `roundId`，`consecutiveCorrect` 永不递增，词永远进不了已掌握。
    → 轮次结束就清快照。
13. **历史条目没有来源 ≠ 就是复习记录** —— 引擎把旧标记折叠进存档时也会写历史条目，
    不标来源就会被当成「复习过」，词提前混进已复习栏。
    → `pushHistory` 必须带 `source`（`session` / `learning`）；
    旧档没有这个字段的，按复习记录回推。
14. **「只有一个返回入口」要按视图查，不是按整页查** —— 删掉游戏页右上角的 `Exit`，
    章节列表左上角的 `levelsBackBtn`（显示为 `Start screen`）却还在，两键相邻做同一件事。
    → 断言要覆盖**每一个视图**：模板里删键 + 引擎绑定改空值保护
    （元素不存在时 `$('x').addEventListener` 会抛错，整段脚本挂掉）。
    → 引擎里凡是「往某个按钮旁边塞链接」的分支，键删了就是死代码，要一并删。
15. **离开的落点按「页内层级」算，不按「页面上级」算** —— 引擎的
    `confirmExit()` 原生是「存进度 + 回章节列表」，站点层给它加 `after` 回调
    改成跳学科页，Leave 就越过了章节列表这一级。
    → 弹层文案是落点的线索：「进度会保存，之后可以继续」对应的就是
    章节列表上带 `Resume` 标记的那一章。
    → 判据要查**视图状态**（`#levelsView` 是否 active）+ **URL 仍是闪卡页**，
      只查「跳到学科页了没有」会漏掉「停在别的视图」这一类。
16. **缺陷注入打空 = 判据形同虚设** —— 注入点写在一个已经不接受的参数上
    （给 `openExitDialog(after)` 传回调，而引擎已恢复成不接受回调的形态），
    改动毫无作用，缺陷注入却报「检查没抓住」。
    → 注入前先确认**被改的那行代码仍然存在且真的会改变行为**；
      注入后必须看到**目标断言报 FAIL**，而不是只看到脚本整体 FAIL。
      → 判据本身有效 ≠ 注入有效，两者要分别验。
17. **判据不能依赖「页面还活着」** —— 注入的缺陷让页面崩了（URL 变成
    `chrome-error://chromewebdata/`），`waitForSelector` 抛异常把整个脚本中断，
    断言**根本没机会运行**，缺陷注入因此报「检查没抓住」。
    → 等待要 `.catch(() => {})`，让判据在页面坏掉时也能报出来。
    → 注入用的跳转路径必须是**真实存在的页面**（`../subject.html` 相对
    `site/ap/` 解析成了不存在的 `site/subject.html`，页面直接崩）。
18. **`git checkout <file>` 会连未提交的正式改动一起还原** —— 用来撤掉一次
    临时注入时，把同文件里已经写好的引擎修复也撤了（摘要从 `76bb2354…`
    退回 `e4d20868…`）。
    → 撤临时改动用**文件内备份**（先 `cp` 一份再改），不用 `git checkout`；
      已提交的改动要还原才用 `git checkout`。
    → 撤完必须**重算 sha256 与基线比对**，摘要对不上就是撤错了。
19. **判据写死了「行数」就会随内容变多而崩**（第三次同类坑，V2.7）——
    `verify_v24_modules.js` 断言「学科页正好三个 section」，
    加了第四个就 FAIL 了 5 项。
    但它打印的 `4 sections` / `291 cards` **恰恰是正确的新值** ——
    站点层是现算的，从没写死过数字，过时的只是判据。
    → 判据不说「有几个」，说「这几个在，且标题与链接都对」。
    → **但只改这一句不够**：反向验证立刻抓出，把 Section 2 改名成
      「Part Two」时新判据没抓住（它只在找标题文本）。
    → 根治：给行加**稳定标识**（`data-section`），判据按 id 逐行核对。
    → 这是第 17 条的完整版：**写判据要用稳定的标识，不要用会跟别人撞的显示文字。**
20. **反向验证里「构建先拦下」也算抓住** —— 注入「行标题改成读不出数量」时，
    构建阶段就报 `row title does not say how many course sections it covers`，
    浏览器检查根本没机会跑。
    判定脚本的期望串只写了浏览器那条消息，就报成「没抓住」——
    其实是被抓住的，只是判据写窄了。
    → 期望串写成**列表**：任一环节报出预期消息即算抓住。
21. **期望串的语言要与检查器一致**（本轮第三次「判据自身是 bug」）——
    检查器输出中文，期望串写成英文，于是 6 组注入全报「没抓住」，
    而检查器其实每次都报了 FAIL。
    → 写期望串前先看一眼检查器的实际输出，别凭印象写。
22. **判据写死「行数」在两个学科上连着踩**（V2.8）——
    V2.7 修了 `verify_v24_modules.js`（Social Science），
    同一轮里 `verify_v25_modules.js`（Science）也写着「正好两个 section」，
    本轮加第三个 section 时同样 FAIL 5 项，打印出的
    `3 sections` / `178 cards` 又是**正确新值**。
    → 一次改动要连带检查**所有按行数写的判据**，别只修被报错的那一个。
    → 根治办法已在 V2.7 定下：章节行带 `data-section`，
      判据按 id 逐行核对。V2.8 直接套用，未再重犯。
23. **派生校验脚本时，`run_check` 里的路由也要改**（V2.8）——
    V2.8 反向脚本由 V2.7 派生，字符串替换改了 CASES 里的名字与期望，
    却漏了 `run_check` 里指向浏览器检查脚本的路径 ——
    注入全打向 V2.7 的脚本，于是 2 组报「没抓住」（exit=0，检查器压根没跑）。
    → 派生后**先 grep 一遍旧名字**，包括函数体里的路径。
    → 症状：`exit=0` 且输出里没有该 case 的任何消息 → 多半是路由指错文件。
24. **判据写死「行数」在第三个学科上撞破**（V2.9）——
    `verify_v26_modules.js` 断言 Fine Arts 与 Literature 的学科页
    「正好一行」，本轮给 Literature 加了 Section 4 一行，它就 FAIL。
    它打印的 `4 sections` / `77 cards` 又**是正确新值**。
    → 第三次同型，所以办法必须是**一次性的**：
      改判据时**把这一类判据全部找出来**一起改，
      而不是等报错再改下一个。
    → 本轮改法与 V2.7 一致：行带 `data-section`，判据按 id 逐行核对；
      Subjects 页的学科合计改为**从 `LH_SITE` 现算**，不再写死行数。
25. **`.”` 结尾的句子是完整的，句号在引号里**（V2.9）——
    清洗规则原写「定义以句号结尾」，判据原写 `text.endsWith('.')`，
    遇到 `…or “as.”` 这种（句号在右引号内）就判成「没结尾」，
    于是被补出第二个句号：`。”.`。
    → 站内早有这种卡片（`First-Person Point of View` 结尾是 `“I.”`），
      只是 txt 词库前两份恰好没有，撞不上。
    → 修法：先剥掉结尾的右引号再判句号（`import_txt.ends_sentence`）。
    → **连带要修判据**：V2.9 新判据先写错了（用 `/\.$/`），
      `verify_v27/28_modules.js` 里同一个写法也要一起改 ——
      否则将来任何一个 txt 牌组碰到这种卡片就会误报。
26. **反向验证里「构建先拦下」也算抓住**（V2.9 再次确认）——
    注入「把 Section 4 并进产品牌组」，构建阶段先报
    `duplicate terms`（三个同名词撞车），浏览器检查没机会跑。
    期望串要**同时列出构建与浏览器两条消息**。
    → 但**构建先拦下不等于浏览器判据无效**：
      单独把卡片改名后合并（绕开重复词检查），
      浏览器判据照样报 `the product deck is untouched`。
      两件事要分开验证，别混为一谈。

27. **行标题可以带括号标注，但括号里不能有数字**（V2.9）——
    Literature Section 4 的行标题是
    `Section 4 (First Four Shorter Selections)` —— 括号里说明这一段
    包含哪些选读。
    → 章节数仍从前半段读（`Section 4` → 1 个 course section），
      所以 Subjects 卡的数字不受影响。
    → **括号里带数字一律拒绝**：否则 `Section 4 (2 Sections)` 会有两个数字，
      站点显示的那个与标题说的那个可能对不上。
      规则在 `build.course_section_count`，判据 `tools/verify_build_titles.py`。
    → 扩展正则时**必须回归验证原有行为不变**：
      不含括号的 15 个标题样本，改前改后解析结果差异 0。
    → 标题里的括号**只加在行标题**（学科页 / 复习中心 / 复习会话的行），
      不加在模块的 `subjectLine`（闪卡页欢迎屏）与 `sections[].label`
      （引擎内部标签）—— 前者是显示文本，后者是引擎字段。

28. **溢出必须用几何量测，且要等卡面落定**（V2.9 验收时补上）——
    「零溢出」以前是口头结论，没有可复跑的脚本。
    → 新增 `tools/verify_card_overflow.js`：真打一轮，
      用**引擎自己那套口径**（文字块高 vs 卡面内容盒高，正反两面都测）。
    → **必须等卡面落定再量**：引擎在翻卡过程中先写新释义、后写词条，
      中途取样读到的是「还没上屏的卡」，量出来的数字是假的。
      判据用 `state.transitioning` / `state.swapping` 判断是否落定。
    → **章节按位置找，不按 id 找**：引擎把章节 id 重编号成
      `chapter1 / chapter2`，数据文件里还是 `1.1 / 1.2` ——
      按 id 匹配会全部落空，测出「0 张卡，零溢出」的假绿。
    → **计数与判据要分开**：去重集合只用于计数，
      几何判据**每次都要跑**，否则第二个视口会整个跳过后续检查。
    → **反向验证必须能造出真溢出**：引擎会自动缩字，
      普通的超长文本会被缩到装得下，判据抓不到。
      要造就得造到**缩到下限仍装不下**（约 2000 字符），
      实测抓出 3 处、退出码 1。

29. **反向验证的注入会污染构建产物，而「树干净」不覆盖产物**
    （V3.0 撞出，V2.9 脚本同源缺陷一并修）——
    注入「删掉成品牌组一张卡」后重建站点，注入撤销时**只还原源文件，
    不重建产物** → `site/ap/assets/data/modules.js` 留着那张被删的卡。
    下一轮跑 `verify_v26_modules.js` 就报「成品牌组 70 卡 ≠ 71 卡」，
    看起来像成品牌组被改了，实际是**产物陈旧**。
    🔴 **排查这类「明明没改却 FAIL」先重建产物再判** ——
    否则会去查一个根本没被碰过的文件。
    → `tracked_files()` 原本只列 `assets/content/templates/tools/docs`，
      **不含 `site/`** → 产物残留对「树干净」完全隐形。
    → 修法：`product_files()` 单独列出产物，
      反向验证跑完**先重建再比对**，产物与源一起纳入 digest 比较。
    → 反向验证的两个脚本（v29 / v30）都改了。

30. **json 缩进错了也能解析，且后果是「行被悄悄丢掉」**
    （V3.0 撞出）——
    编辑 `content/sites/ap.json` 时把某个学科的 `sections` 数组
    提前闭合，**JSON 依然合法**，但那一行学科被挪到了数组外面 ——
    构建照跑，导航少一行，没人报错。
    → 反向验证脚本开头的「json 往返一致」检查能抓住：
      它要求文件渲染回 json 后与原文逐字节相同，缩进一错立刻 FAIL。
      这是「排版检查」而不是「语义检查」，但恰好是这类错误的哨兵。
    → 反向验证跑失败后**先重建产物**（见第 29 条），再继续下一轮。

31. **course section 一行一个，行标题的区间只能从 1 起**（V3.0 定，验收后收紧）——
    旧规则假定一个成品装 Sections 1-3、牌组章节 1..3 与之一一对应，
    所以标题不能从 2 起数。曾一度放宽成「区间可从任意数字起」，
    为的是容下 `Sections 4-5` 那一行 —— 但那一行本身是错的：
    Section 4 与 Section 5 是两个独立的 Section，各有自己的名字。
    → **区间规则回到「必须从 1 起」**，
      学科级约束保留并扩到三行：一个学科的所有行合起来必须把
      course section 1..N 覆盖齐、不重不漏（`build.py` 的 `subject_sections()`）。
    → 旧规则挡不住的场景现在挡住了：
      漏一节（`Sections 1-3` + `Section 4` + `Section 6`）与两行抢一节
      （`Sections 1-3` + `Sections 3-4` + `Section 5`）都会让构建拒绝 ——
      重复计数会让站内显示的 section 数与真实的不符。
    → `verify_build_titles.py` 两层各一组用例：标题级 + 学科级各一组。

32. **牌组自称的 course section 与行标题是两处独立记录，必须互相核对**
    （V3.0 加）——
    txt 牌组的模块带 `courseSections`（从源文件标题行读出），
    行标题说的是同一件事。两者若不核对，改一处不改正处，
    站内会显示的 section 数与牌组实际装的就不一样。
    → 构建阶段核对：模块的 `courseSections` 必须等于行标题区间的展开。
    → 反向验证注入「Section 4 的行标题改成 `Section 5`（说另一节）」，
      构建当场拒绝（`holds course sections`）。

32b. **一份词库说了两节就是两份词库，导入器当场拒绝**（V3.0 验收补）——
    首版把 Section 4 与 Section 5 合成一个牌组 `Sections 4-5`（93 卡 / 5 章），
    **验收不通过**：两者是课程里的两个独立 Section，各有自己的名字，
    合并等于让一行代表两段没人称作一段的课。
    → 源文件按标题行拆成两份（`ap-fine-arts-section4.txt` 37 卡 /
      `ap-fine-arts-section5.txt` 56 卡），**两份拼起来与原文逐字节一致**；
    → 导入器加一条拒绝：源文件说了两节就要求拆开再导（`import_txt.py`），
      这样这次合并没法再犯；
    → 学科级「不重不漏」约束扩到三行：
      `Sections 1-3` + `Section 4` + `Section 5` 覆盖 1..5；
    → 反向验证专门注入「把两节合并回一行」，构建当场拒绝
      （`does not say how many course sections`）——
      验收意见成了判据，不只是这次的一次性修改。
    → 区间规则随之**收紧**回「必须从 1 起」：
      首版为了让 `Sections 4-5` 成立而放宽过，现已不需要。

33. **词条尾部的方括号标记不是词条的一部分**（V3.0 加进清理项）——
    源文件里 `in Pursuit of Venus [infected]` 带了作者留的批注。
    站内 606 个词条无一带方括号 → 卡面上撞见一个看不懂的括号没有意义。
    → 清洗规则加第 4 项：词条尾部方括号标记去掉，词条本身不动。
    → 源文件**逐字保留**（`docs/sources/` 里那行仍带标记），
      清洗只发生在站内模块这一侧。

34. **改了行标题却没重建产物，下一个脚本的基线就是错的**（V3.0 验收补）——
    `verify_build_titles.py` 拿真 `ap.json` 做注入：改行标题 → 构建 → 还原。
    还原的只是**源文件**，产物留在了最后一次注入的变体上。
    接着跑的反向验证把当前产物当基线 → 比对时必然不等 → 报「树不干净」，
    而真正的错在**上一个脚本**。
    → 收尾时**重建一次产物**再比对（`verify_build_titles.py` 现在这么做）。
    同一类错见第 29 条（反向验证污染产物）—— **凡是会重建的脚本，
      收尾都必须重建**。
    → 教训：报「树不干净」先问**是谁留下的**，
      用 `git stash` / 手动重建确认，别直接改判定。

35. **CNAP 归档目录被重组后，按相对路径找就找不到成品**（V3.0 验收补）——
    归档从 `产品侧/学术备战支持/闪卡html/` 挪进
    `学术备战学习游戏包/闪卡/闪卡html （初级站）/初级站/`，
    里面的目录也改名（`AP_Flashcards/` → `CNAP_Flashcards html/`）。
    `cnap-sources.json` 里记的是相对路径 → 七个成品全部「不在归档里」。
    → **登记改成按成品文件名定位**：先试登记里的路径，
      找不到就按文件名在归档里找；归档里 17 个 html 文件名**全不重名**，
      找到多个则报错而不是随便挑一个。
    → 归档是用户的地盘，会挪会改；**判据不能钉死在路径上**。

36. **没有用户明确要求，不得自行添加显示名**（V3.0 验收补）——
    首版给 Fine Arts 两行擅自加了括号里的课程名
    （`Section 4 (Global Currents)` / `Section 5 (Journeys of Hope)`），
    理由是「照 Literature `Section 4 (First Four Shorter Selections)` 的先例」——
    但那个先例**是用户在 V2.9 任务里明确要的**，不是可以照搬的惯例。
    → **「有先例」不等于「可以自己加」**：先例成立的前提是用户认可过它。
    → 站内 13 个牌组的 `subjectLine` 一律 `AP <学科> Section <N>`；
      有名字的那一个（Literature Section 4）是用户点名要的。
    → **用户给的源文件里有名字 ≠ 站内该显示那个名字**：
      源文件逐字保留是存档义务，站内显示是产品决定，两件事分开。
    → 拆开看：某处显示了一个用户没提过的名字 → 直接删，别找理由保留。

---

## 9. 已知取舍（别当 bug 修）

1. **`file://` 下 Chrome 与 Firefox 行为不同** —— Chrome 共用存储域，仪表盘能读到
   闪卡页进度；Firefox 每个文件独立 origin，读不到。部署到服务器后无此问题。
2. **AD 站只有 1 章**，Review 页的「未完成章节」列表恒为空 —— 该站无法处于「部分完成」状态。
3. **引擎头部的注释写着早期模块名** —— 内容隔离扫描前会剥离注释，引擎保持字节一致。
4. **Review 页不再有「未完成章节」**（2026-11-26 重构）—— 那块面板讲的是学习进度，
   混进复习路径会让两条路径纠缠。进度信息在 Subjects 页的科目进度条与 Overview 页的仪表盘上仍在。

---

## 10. 加新学科

> 2026-12-14 起，成品闪卡一律走 CNAP 归档接入，流程见 §2 第 14 条。
> 2026-12-15 起，**没有成品时**走 txt 词库接入，流程见 §2 第 17 条。

1. 在 `content/modules/` 放题库 JSON，`storeKey` 用新命名空间
2. 在 `content/sites/<site>.json` 登记学科与章节
3. `python tools/build.py <site>`

构建会校验：storeKey 不重复、同学科内 term 不重复、每个 Section 指向存在的题库。
校验不过就中止，不写文件。

**从 txt 词库接入（无成品时）**：

```bash
# 1. 源 txt 逐字存进 docs/sources/<模块 id>.txt
# 2. 导入（章节张数按主题切分，写进来源登记）
"$PY" tools/import_txt.py docs/sources/<模块 id>.txt \
    --game-id <模块 id> --title "<学科名>" --subject-line "<学科名> Section N" \
    --label "Section N" --chapter-sizes 16,17,21,13
# 3. 登记导航
"$PY" tools/register_module.py --site ap --subject <学科 id> \
    --section-id <章节 id> --title "Section N" --module <模块 id>
# 4. 构建 + 校验
"$PY" tools/build.py ap && "$PY" tools/verify_content.py && "$PY" tools/verify_txt_sources.py
```

**加学科后复习中心不用改**：学科 Tab、Section 列表、待复习数量都是从
`LH_SITE` 与题库现算的。唯一要求是**同一个 Section 的 term 不能重名**
（构建已校验）—— 复习主键含学科与章节，同名词也能分开存。

---

## 11. 迭代与回滚

- 迭代工作区：`iterations/iter-01/`（工作区 + `_baseline/` 快照 + `rollback.sh`）
- 回滚：`cd iterations/iter-01 && bash rollback.sh`
  → 当前 `learning-hub-v2/` **改名保留**为 `.rollback-saved-<时间戳>`，再恢复快照，逐文件比对 sha256。
- 合并前的旧站副本：`测试demo/.merged-saved-20261124-143931/`

---

## 12. 文件清单

**源码（手改这里）**

```
content/sites/{ap,ad}.json
content/modules/*.json
assets/css/{tokens,shell,flashcards,theme-flashcards,review}.css
assets/js/{engine,site,player,review-store,review,review-session}.js
templates/{site,flashcards,404,review-session}.html
tools/{build.py,import_cnap.py,import_txt.py,register_module.py,check_css_vars.py,
      verify_content.py,verify_baseline.py,verify_cnap_sources.py,verify_txt_sources.py,
      verify_txt_negatives.py,verify_build_titles.py,verify_browser.js,verify_file_mode.js,
      verify_card_overflow.js,verify_v24_modules.js,
      verify_v25_modules.js,verify_v27_modules.js,verify_v28_modules.js,
      verify_v29_modules.js,verify_v29_negatives.py,
      verify_v30_modules.js,verify_v30_negatives.py,shots.js,
      game-baseline.json}
```

**产物（构建生成，勿手改）**

```
site/ap/{index,subjects,subject,review,flashcards,404}.html + site/ap/assets/**
site/ad/ 同上
shots/  截图
```

**基线（只读）**

```
tools/game-baseline.json        引擎与闪卡样式的 sha256
docs/baseline/content/         上一次验收通过的内容（逐卡比对的依据）
docs/baseline/cnap-sources.json 每个模块是从哪份 CNAP 成品来的
docs/baseline/txt-sources.json  每个模块是从哪份 txt 词库来的（含章节切分）
```

**源材料（只读）**

```
docs/sources/*.txt              词库原件，逐字保留，供 txt 牌组逐卡核对
```
