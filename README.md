# <img src="public/mark.svg" width="32" height="32" alt=""> Sailpad

一款面向 Windows 的本地优先中文笔记应用。支持区块编辑、LaTeX、代码高亮、无限画布、Base 数据库和本地 MCP。

[![CI](https://github.com/skweo/sailpad/actions/workflows/ci.yml/badge.svg)](https://github.com/skweo/sailpad/actions/workflows/ci.yml) [![License](https://img.shields.io/badge/license-MIT-256249)](LICENSE)

## 功能

- 区块笔记、标题折叠、分割线、Emoji、标签页和全局搜索
- 行内公式、段落公式和 LaTeX 渲染
- C/C++、Python、MATLAB、HTML、Bash、Go、CSS、JSON、Markdown、R、Rust、PHP、PowerShell 等代码高亮
- 无限画布，支持文字、图片、笔记引用、实体关系图谱、脑图和电路图
- 画布支持框选、对齐、网格吸附、空白背景和 Emoji
- 关系图谱支持人物、项目、笔记和自定义实体
- 电路元件支持旋转、标注、改色、LED 发光和开关通断互动
- Base 表格、看板、列表、画廊、日历、时间轴、图表和关联记录
- JSON 备份、CSV 导入、本地文件夹跳转和自动备份
- 本地 MCP Server，可让 Codex 搜索和修改笔记

## 启动网页端

需要 Node.js 24 或更高版本。

```sh
git clone https://github.com/skweo/sailpad.git
cd sailpad
npm ci
npm run build
npm start
```

打开 <http://127.0.0.1:5186>。

开发模式：

```sh
npm run dev
```

## Windows 桌面端

需要 Rust stable 和 Windows 桌面 C++ 构建工具。

```sh
npm ci
npm run desktop:build
```

安装包位于 `src-tauri/target/release/bundle/`，包括 NSIS 和 MSI。当前只构建 Windows x64。

## MCP 接入 Codex

先启动 Sailpad，再在 Codex 的 `~/.codex/config.toml` 中加入：

```toml
[mcp_servers.note_one]
command = "node"
args = ["<项目目录>/mcp/server.mjs"]
cwd = "<项目目录>"
startup_timeout_sec = 10
default_tools_approval_mode = "prompt"
```

支持的工具包括：

`search_notes`、`read_note`、`create_note`、`update_note`、`append_block`、`move_block`、`link_notes`、`list_backlinks`、`delete_note`、`restore_note`

MCP 通过本机桥接工作，不上传笔记。

## 项目结构

```text
src/main.tsx       应用入口和编辑器
src/Canvas.tsx     无限画布
src/graph.ts       画布数据和关系图谱
src/Circuit.tsx    电路元件
src/editor/        区块编辑、代码和表情
src/math/          公式渲染
src/base/          Base 数据库
mcp/               MCP Server
server/            本地文件夹和备份服务
src-tauri/         Windows 桌面端
```

## 开发检查

```sh
npm run build
npm run desktop:build
```

## 许可

MIT License。第三方依赖按各自许可证使用。
