<p align="center"><img src="public/mark.svg" width="64" alt="Note One"></p>

# Note One

[![CI](https://github.com/skweo/note-one/actions/workflows/ci.yml/badge.svg)](https://github.com/skweo/note-one/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-256249)](LICENSE)
[![Node 24+](https://img.shields.io/badge/node-24%2B-256249)](https://nodejs.org/)

在电脑上用区块记录知识，用画布画出联系，再用 Base 把资料整理成可切换视图的数据库。Note One 在本机运行，无需账号。界面支持简体中文、明暗主题与减少动态效果。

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

## 用一篇笔记试试

1. 按 `Ctrl+Alt+N` 新建笔记，写好标题后按回车。在空行输入 `/` 选择标题、代码块、图片或待办。拖动左侧六点手柄调整顺序，点标题旁的箭头折叠章节。
2. 点击区块左侧的「+」并选择「公式」预览并插入 LaTeX，也可以在正文里直接写 `$E=mc^2$` 或 `$$\int_0^1 x^2\,dx=\frac{1}{3}$$`。移出公式显示排版，点击结果修改源码。还支持 `\(...\)` 和 `\[...\]`。每个公式写在同一个文本区块内，代码块保留原文。支持的命令见 [KaTeX 文档](https://katex.org/docs/supported.html)。
3. 点「新建画布」，双击空白处写卡片。拖动边缘圆点建立连线，滚轮缩放，拖背景平移。底部「笔记」可以引用刚才的页面。文字卡片退出编辑后也会渲染公式。
4. 点「新建 Base」，在顶部命名。点击标签旁的「+」新建视图，点击当前标签或「视图设置」修改布局、名称、页面图标、直接编辑名称、打开方式与数据来源。各视图独立保存排序、筛选、搜索和可见属性。旧版卡片配置会保留为画廊视图。
   - 表格、列表和画廊支持编辑标签和收藏。开启「直接编辑名称」后点铅笔改名。附件行打开所属页面，标签与收藏归属该页面。侧边和居中预览显示文字摘要，可整页打开编辑。
   - 看板按笔记本或收藏分组时，拖动卡片会修改页面所在笔记本或收藏状态。按类型分组时只读分类。未限定笔记本时可在笔记本看板里新建群组，再添加页面。
   - 日历、时间轴和动态使用页面最后修改时间。图表统计分组数量，管理面板汇总页面、收藏与附件。地图是离线经纬度网格，标签中可填写 `@31.23,121.47` 定位。
5. 按 `Ctrl+K` 搜索，点右上角太阳或月亮切换主题。首次打开采用系统配色。
6. 拖动左侧栏右边缘调整宽度，浏览器会记住设置。单击分隔线收起侧栏，按 `Ctrl+\` 或点左上角的按钮切换显示。
7. 将鼠标移到左侧栏的页面上，点右侧图钉可在当前笔记本内置顶或取消置顶，最近置顶的页面排在最前。点垃圾桶将页面移入回收站，可从左下角「回收站」恢复。

### 编辑器快捷操作

- 按 `Enter` 新建区块，按 `Shift+Enter` 在当前块内换行。代码块中也可按 `Enter` 跳到下方新段落，按 `Shift+Enter` 继续写代码。
- 点击左侧「+」在该区块下方插入。光标所在的空段落会提示「按 / 插入区块」，可以输入 `/分割线` 或 `/公式` 后按回车。
- 从正文左侧或右侧空白拖入正文，框选连续的顶层区块。嵌套子块和折叠内容随父块一起操作。拖动底部工具栏的六点手柄或按 `Alt+↑/↓` 移动。用 `Ctrl+C` 复制、`Ctrl+D` 创建副本、`Delete` 删除、`Esc` 取消框选。
- 选中文字后点击浮动工具栏的「行内代码」或按 `Ctrl+E` 切换等宽高亮。选择同一段里的 `E=mc^2` 或 `\frac{a}{b}` 等源码，点「转为行内公式」或「转为段落公式」。段落公式独占一个可拖动区块。
- 输入 `/表情` 并按回车，在底栏选择最近使用、笑脸、人物、动物、食物等分类。方向键移动，回车插入。也可以在正文输入 `:smile` 搜索。
- 输入 `/代码块` 后用左上角菜单切换语言。支持 C、C++、Python、MATLAB、HTML、Bash、Go、AsciiDoc、CSS、JSON、Markdown、R、Rust、PHP、PowerShell、JavaScript、TypeScript、JSX、TSX、Java、C#、LaTeX、SQL、YAML 和 XML。纯文本 / ASCII 模式保留空格和等宽对齐。高亮规则随应用打包，按需加载。

| 公式编辑 | 无限画布 |
| --- | --- |
| [![亮色公式编辑器](docs/screenshots/editor.png)](docs/screenshots/editor.png) | [![亮色画布](docs/screenshots/canvas.png)](docs/screenshots/canvas.png) |
| [![暗色公式编辑器](docs/screenshots/editor-dark.png)](docs/screenshots/editor-dark.png) | [![暗色画布](docs/screenshots/canvas-dark.png)](docs/screenshots/canvas-dark.png) |

## 设置和 CSV 导入

点左下角「设置」或按 `Ctrl + ,`，可搜索并调整主题、高对比度、过渡动画、正文字号、页面宽度、编辑时间和侧边栏间距。设置保存在当前浏览器中。

在「备份与导入」选择「导入 CSV」，预览前 5 行并确认首行是否作为表头。确认后会在当前笔记本新建一篇以文件名命名的可编辑表格笔记。导入时保留前导零和单元格换行。支持 UTF-8、带 BOM 的 UTF-16、GBK 及逗号、分号、制表符分隔。单文件上限为 5 MB、3000 行、100 列和 2 万个单元格。

## 数据放在哪里

笔记、画布、Base 和附件自动保存到当前浏览器的 IndexedDB。更换浏览器、用户配置或访问地址会打开不同的数据空间。清理站点数据前请先备份。

- 「本地文件夹」可以打开项目目录和备份目录。Windows 可点「选择本地文件夹并固定」，也可以粘贴本机已有目录的绝对路径，再点「打开并固定」。快捷方式只留在当前浏览器，不包含在笔记备份中。
- 「将全部笔记备份到此文件夹」在用户主目录的 `Note One/Backups` 下新建一份 JSON，包含回收站。每次生成新文件。超过 128 MB 时用「备份与导入」下载。备份是明文，请保存在可信的位置。
- 用「备份与导入」选择可信的 JSON 可将内容作为副本恢复。单篇笔记还可导出 Markdown，完整迁移请用 JSON。
- 本地目录操作依赖随项目提供的服务。仅静态托管前端时使用浏览器下载与导入。Windows 是主要测试环境。

## 项目结构

```text
src/
  main.tsx          应用入口、导航与区块编辑器
  storage.ts        本地存储和备份导入
  Preferences.tsx   设置窗口与本机偏好
  ImportCSV.tsx     CSV 文件预览和导入
  csv.ts            字符编码、分隔符识别和表格转换
  folding.ts        章节折叠
  base/             表格、卡片视图和索引
  editor/           代码高亮、选区工具栏、分割线与表情面板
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
