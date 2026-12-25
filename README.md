<p align="center"><img src="public/mark.svg" width="64" alt="Note One"></p>

# Note One

[![CI](https://github.com/skweo/note-one/actions/workflows/ci.yml/badge.svg)](https://github.com/skweo/note-one/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-256249)](LICENSE)
[![Node 24+](https://img.shields.io/badge/node-24%2B-256249)](https://nodejs.org/)

Note One 是一款面向电脑的中文本地笔记应用。用区块写正文、代码和公式，用无限画布连接笔记，再用 Base 从不同角度查看同一批资料。无需注册账号。

> **保存位置**　笔记随浏览器配置和访问地址保存在本机。请固定使用同一个地址，并在清理网站数据、换浏览器或换电脑前导出完整 JSON 备份。多窗口同时编辑时请留意更新提示和冲突副本。

[启动](#启动) · [写笔记](#写笔记) · [整理与搜索](#整理与搜索) · [无限画布](#无限画布) · [Base 数据库](#base-数据库) · [备份与迁移](#备份与迁移) · [Windows 桌面端](#windows-桌面端) · [保存与冲突](#保存与冲突) · [AI 接入](#ai-接入)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/base-dark.png">
  <img src="docs/screenshots/base.png" alt="按类型分组的 Base，显示笔记、画布和收藏状态">
</picture>

## 启动

安装 [Node.js 24](https://nodejs.org/) 或更新版本。第一次安装依赖需要联网。Windows 用户下载并解压源码后，可双击 `Note One.cmd`，启动窗口保持打开即可。也可以在终端运行以下命令。

```sh
git clone https://github.com/skweo/note-one.git
cd note-one
npm ci
npm run build
npm start
```

打开 [本机应用](http://127.0.0.1:5186)。停止服务可按 `Ctrl+C`。更新源码后重新执行 `npm ci` 和 `npm run build`，再启动服务。开发时用 `npm run dev`，两种服务共用 5186 端口，请一次运行一个。

### Windows 桌面端

项目现在提供 Tauri Windows 桌面包，适配 Windows x64。安装包由 `npm run desktop:build` 生成，文件位于 `src-tauri/target/release/bundle/`。

```sh
npm ci
npm run desktop:build
```

构建桌面端还需要 Rust stable 工具链和 Windows 的桌面 C++ 构建工具。安装完成后重新打开终端，让 `cargo` 命令加入 PATH。

生成的安装包包括 NSIS 安装程序和 MSI 安装程序。桌面端直接使用 Rust 命令处理文件夹选择、打开目录、自动备份和 MCP 桥接，不需要额外启动 `Note One.cmd`。当前桌面端只发布 Windows 版本，iOS 和 Linux 暂不包含在构建目标中。

## 写笔记

按 `Ctrl+Alt+N` 新建笔记，输入标题后按回车进入正文。在空段落输入 `/` 搜索区块类型。点左侧的 `+` 会在当前块下方插入，即使当前块为空也会保留它。

| 操作 | 用法 |
| --- | --- |
| 新建区块 | 按 `Enter`。在正文中间按下会把后半段移到新块。在代码块中按下会跳到下方新段落。 |
| 块内换行 | 按 `Shift+Enter`，也可在代码块内继续写下一行。 |
| 标题与列表 | 用 `/` 插入标题、引用、有序或无序列表、可折叠列表和待办。点标题旁的箭头折叠章节。 |
| 移动区块 | 拖动左侧六点手柄。从正文两侧空白拖入可以框选连续的顶层区块，子块和折叠内容随父块移动。 |
| 批量操作 | 框选后拖动底部手柄，或按 `Alt+↑` / `Alt+↓` 移动。`Ctrl+C` 复制，`Ctrl+D` 创建副本，`Delete` 删除，`Esc` 取消。 |
| 行内代码 | 选中文字，按 `Ctrl+E` 或点击浮动工具栏的「行内代码」。 |
| 分割线与表情 | 输入 `/分割线` 或 `/表情`。表情面板底栏可切换分类，支持最近使用和肤色选择。 |
| 撤销与重做 | 使用顶部箭头，正文也支持 `Ctrl+Z` 和 `Ctrl+Y`。 |

### 公式与代码

输入 `/公式` 预览 LaTeX，选择行内公式或独立的段落公式。也可以选中同一段内的源码，通过浮动工具栏直接转换。点击排版结果可编辑源码，移开光标后重新渲染。

| 用途 | 示例 | 另一种定界符 |
| --- | --- | --- |
| 随正文显示 | `$E=mc^2$` | `\(E=mc^2\)` |
| 独立展示 | `$$\frac{a}{b}$$` | `\[\frac{a}{b}\]` |

公式由 [KaTeX](https://katex.org/docs/supported.html) 渲染。行内代码和代码块中的公式保留原文。

输入 `/代码块` 后用左上角菜单切换语言。支持 C、C++、Python、MATLAB、HTML、Bash、Go、AsciiDoc、CSS、JSON、Markdown、R、Rust、PHP、PowerShell、JavaScript、TypeScript、JSX、TSX、Java、C#、LaTeX、SQL、YAML 和 XML。纯文本 / ASCII 模式保留空格和等宽对齐。高亮规则随应用打包，按需加载。

| 公式编辑 | 无限画布 |
| --- | --- |
| [![亮色公式编辑器](docs/screenshots/editor.png)](docs/screenshots/editor.png) | [![亮色画布](docs/screenshots/canvas.png)](docs/screenshots/canvas.png) |
| [![暗色公式编辑器](docs/screenshots/editor-dark.png)](docs/screenshots/editor-dark.png) | [![暗色画布](docs/screenshots/canvas-dark.png)](docs/screenshots/canvas-dark.png) |

## 整理与搜索

- 在正文输入 `[[`，输入标题关键词后用方向键和回车选择页面，也可以直接新建。输入完整的 `[[唯一标题]]` 可自动关联已有页面。链接按页面 ID 保存，改名后仍可跳转。
- 点击顶部「目录与反向链接」查看分级目录、引用当前页面的段落和画布，以及本页链接的目标。点击反向链接可回到引用处。
- 按 `Ctrl+K` 搜索标题、笔记本、标签、正文、Base 视图和画布文字。用空格分隔多个关键词，可跨段匹配。按类型筛选，用方向键选择并回车定位。
- 打开页面会在顶部添加标签，重复打开会切换到已有标签。点标签上的 × 或鼠标中键关闭，刷新后恢复当前窗口的标签。关闭标签会保留笔记。
- 笔记右上角的星标可加入「我的收藏」。
- 侧栏图钉将页面置顶到所属笔记本，最近置顶的排在最前。垃圾桶将页面移入回收站，从左下角「回收站」选择页面恢复。
- 拖动侧栏右边缘调整宽度，单击收起。按 `Ctrl+\` 切换侧栏。按 `Ctrl+,` 打开设置，可调整明暗主题、对比度、动画、字号、正文宽度和列表间距。

## 无限画布

点击「新建画布」，双击空白处添加文字卡片。底部可插入图片、笔记引用和 Emoji，引用卡片上的箭头能打开原页。拖动卡片边缘的圆点建立连线，滚轮缩放，拖动背景平移。文字卡片退出编辑后会渲染公式。右键菜单会根据卡片、连线和空白画布显示对应操作。

| 绘图工具 | 用法 |
| --- | --- |
| 关系图谱 | 手动添加人物、项目、笔记和自定义实体，连接任意实体之间的关系。仍可按笔记链接生成可拖动的节点和箭头，双击笔记节点打开原页。 |
| 脑图 | 添加中心主题，选中节点后添加子主题或同级主题，用「自动排版」整理分支。 |
| 电路图 | 支持电阻、电容、电感、二极管、LED、开关、电池、电压源、接地、接点、保险丝、继电器、晶体管、运算放大器和灯泡。元件可以自由角度旋转、命名、改色和标注，LED 与开关提供基础的发光和通断互动。 |
| 画布编辑 | 在选择模式下框选多个对象并整体移动，支持网格吸附、空白背景、左右和上下对齐、三角形、五边形、六边形、星形、简单画笔和橡皮擦。 |
| 连线 | 支持方向、颜色、粗细、标签、直线或折线，以及在连线中间添加接点。 |

## Base 数据库

Base 汇总当前笔记库的页面和附件。点击视图标签旁的 `+` 新建视图，点当前标签或「视图设置」修改名称、布局、页面图标、打开方式和数据来源。各视图独立保存搜索、筛选、排序和可见属性。

| 布局 | 可以做什么 |
| --- | --- |
| 表格、列表、画廊 | 查看属性、编辑标签和收藏。启用「直接编辑名称」后点铅笔改名。附件行的收藏和标签归属原页面。 |
| 看板 | 按笔记本、收藏或类型分组。跨笔记本拖动会实际移动页面，跨收藏分组拖动会改变星标。按类型分组时不能拖动改类型。 |
| 日历、时间轴、动态 | 按页面最后修改时间浏览资料。 |
| 图表、管理面板 | 比较分组数量，查看页面、附件、收藏数量和近期更新。 |
| 地图 | 在标签中填入 `@31.23,121.47` 这样的纬度、经度，在离线网格上定位。 |

在表格、看板、列表或画廊中点击记录旁的「＋ 关联」，选择另一个 Base，勾选其当前视图中的页面。可以关联多条记录。目标库对应记录会显示反向关联。点击关联名称打开页面，点 × 解除关联。通过「属性」控制关联字段是否显示。每个 Base 都从本机笔记库取数，可分别按笔记本设置筛选范围。

页面可整页打开，也可以先在侧边或居中预览文字。旧版卡片视图会以画廊形式显示。

## 备份与迁移

| 目的 | 操作 |
| --- | --- |
| 完整备份 | 左下角「备份与导入」→「导出全部笔记 (.json)」。包含笔记、画布、Base、附件和回收站。备份为明文，请妥善保管。 |
| 换电脑或恢复 | 在目标浏览器中选择「导入备份为副本」。导入会新增副本，重复导入同一份文件会产生重复页面。核对笔记和画布引用后再清理旧数据。 |
| 单页导出 | 在右上角「更多操作」导出 Markdown，或导出画布与引用笔记。Markdown 适合分享正文，完整迁移请使用 JSON。 |
| 导入 CSV | 在「备份与导入」选择 CSV，预览前 5 行并确认是否使用首行表头。导入会新建一篇可编辑的表格笔记。 |
| 打开本地目录 | 左下角「本地文件夹」可打开项目或备份目录。Windows 可选择并固定常用路径，也可手动输入绝对路径。 |

CSV 支持 UTF-8、带 BOM 的 UTF-16、GBK 以及逗号、分号或制表符分隔。保留前导零和单元格内换行。单文件上限为 5 MB、3000 行、100 列和 2 万个单元格。

「自动备份」默认开启。每次修改停止约 1.8 秒后，应用会把当前全部笔记写入一个新的 JSON 文件。默认目录是用户主目录下的 `Note One/Backups`，也可以在「设置 → 本地文件夹」中选择 D 盘或其他本机文件夹。目录只保存在当前电脑的浏览器设置中，不会上传到仓库或备份文件。手动备份也会使用这个目录，超过 128 MB 时请改用浏览器下载。本地目录操作依赖随项目提供的服务。备份失败会提示，但不会阻塞编辑。

### AI 接入

Note One 提供一个本地 MCP Server，适合让 Codex 直接搜索、读取、创建和修改笔记。电脑端应用需要保持运行，MCP Server 通过本机桥接读取当前状态并提交操作。

支持的工具包括 `search_notes`、`read_note`、`create_note`、`update_note`、`append_block`、`move_block`、`link_notes`、`list_backlinks`、`delete_note` 和 `restore_note`。

在 Codex 的 `~/.codex/config.toml` 中加入以下配置。路径请替换成你的实际项目目录。

```toml
[mcp_servers.note_one]
command = "node"
args = ["<项目目录>/mcp/server.mjs"]
cwd = "<项目目录>"
startup_timeout_sec = 10
default_tools_approval_mode = "prompt"
```

也可以在项目目录运行 `npm run mcp` 检查 MCP Server 是否能启动。先启动 Note One，再让 Codex 执行 `search_notes` 测试连接。

当前 MCP 是电脑端本地连接，不上传笔记。写入操作默认交给 Codex 的审批机制处理。习惯记录建议先做成可查看、可修改、可删除的本地数据，经过确认后再保存。

## 保存与冲突

- 同一浏览器内的窗口会收到页面更新通知。修改不同字段时自动合并，例如一个窗口写正文、另一个窗口改标题。若双方都修改了同一字段，保存时会保留先前版本为「冲突副本」，请手动核对两份内容。
- 正文、整个画布、Base 视图配置分别作为独立字段处理。应用不提供逐字协同或跨设备同步。完整 JSON 导入会将备份内的笔记链接、画布引用和数据库关联指向对应副本。
- Base 顶部新建会继承当前笔记本和「仅收藏」筛选。新建页面仍需符合搜索词、文件类型等其他条件才能出现在该视图中。

## 项目结构

```text
src/
  main.tsx          应用入口、导航与区块编辑器
  storage.ts        本地存储和备份导入
  merge.ts          多窗口字段合并与冲突检测
  knowledge.ts      链接索引与分段搜索
  Navigation.tsx    页面标签、目录、引用与搜索界面
  Circuit.tsx       电路元件符号
  SidebarResize.tsx 侧栏宽度调整与记忆
  Preferences.tsx   设置窗口与本机偏好
  ImportCSV.tsx     CSV 文件预览和导入
  csv.ts            字符编码、分隔符识别和表格转换
  folding.ts        章节折叠
  base/             页面与附件索引、视图配置及十种布局
  editor/           区块插入与框选、行内格式、代码高亮与表情面板
  math/             公式识别、预览与编辑
  Canvas.tsx        无限画布交互
  graph.ts          画布数据及引用还原
  *.css             布局、主题和过渡
server/local.cjs    文件夹跳转与本地备份
start.cjs           生产构建的本机服务
tests/              Node 行为测试
docs/screenshots/   示例数据截图
.github/            CI 与协作模板
```

## 开发与参与

修改后执行 `npm test` 和 `npm run build`。详见 [贡献指南](CONTRIBUTING.md)、[安全报告](SECURITY.md) 和 [更新记录](CHANGELOG.md)。

项目源码采用 [MIT 许可证](LICENSE)。[BlockNote](https://github.com/TypeCellOS/BlockNote)、[React Flow](https://github.com/xyflow/xyflow)、[KaTeX](https://github.com/KaTeX/KaTeX) 等依赖保留各自的许可。
