# 参与 Sailpad

欢迎用中文或英文提交 Issue 和 Pull Request。报告问题时，请给出浏览器、系统、复现步骤和预期结果。请使用虚构内容制作最小示例，并裁掉截图中的个人路径。

## 本地开发

使用 Node.js 24 及 npm，在项目根目录运行 `npm ci` 和 `npm run dev`。用独立的浏览器配置访问 [本机应用](http://127.0.0.1:5186)，以免测试时改到自己的资料。

- Base 的数据处理放在 `src/base/model.ts`，界面放在 `src/base/Base.tsx`。修改数据结构时保留旧笔记及备份的读取能力。
- 公式解析与编辑器装饰分别在 `src/math/latex.ts` 和 `src/math/Math.tsx`。保留可编辑源码，避免改动代码块。
- 修改本地文件操作后，在桌面服务与 Vite 环境分别验证目标目录，保留本机地址和来源校验。
- 网页与桌面图标共用 `public/mark.svg`。修改后运行 `npx tauri icon public/mark.svg -o output/icons`，用输出目录中的同名文件更新 `src-tauri/icons/`，并检查 16 和 32 像素的显示效果。

## 提交前

运行 `npm test` 和 `npm run build`。界面变更请查看亮色、暗色和窄窗口效果。涉及持久化时，用示例数据检查刷新、导出、导入以及关联页面。

在 PR 中描述触发条件、变化和测试结果。只提交相关源文件和必要的示例，排除个人笔记、备份、凭据和构建产物。
