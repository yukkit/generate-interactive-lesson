# Generate Interactive Lesson

把教学目标、题目、讲义或教材变成可以离线打开的互动课件。当前 Agent 负责教学设计、视觉设计和实现。本地工具可辅助打包和验收，也提供结构化播放器、分章制作和教师编辑。

## 在 Codex 中使用

把仓库根目录作为 Skill 安装。已有安装直接使用指向仓库的目录即可。

```sh
git clone https://github.com/yukkit/generate-interactive-lesson.git
cd generate-interactive-lesson
mkdir -p ~/.codex/skills
ln -s "$PWD" ~/.codex/skills/generate-interactive-lesson
```

调用 `$generate-interactive-lesson` 并提供材料、学生对象和教学目标。新课默认一次和老师确认一个小决策。说「直接交付」时，Agent 会自行规划、制作和验收。

## 运行本地工具

使用 Node.js 24 或更高版本。安装 Chromium 后，浏览器检查会在桌面和窄屏视口运行。

```sh
npm ci
npx playwright install chromium
npm test
```

运行测试和生成离线课件使用本地浏览器与脚本。学生只需用浏览器打开最终 HTML。给长 PDF 建页码索引时，另外安装 Poppler 的 `pdftotext`。

## 跑通一个示例

编译带探索活动和反馈的三角形面积课件，然后在浏览器里打开 `dist/triangle.html`。

```sh
node scripts/build.mjs build examples/triangle/plan.json examples/triangle/content.json dist/triangle.html
```

也可以打包曲线、旋转和分步揭示示例，打开 `dist/interactions.html` 直接操作。

```sh
mkdir -p dist
cp examples/interaction-components.html dist/interactions.html
node scripts/embed-simulation.mjs dist/interactions.html
```

## 制作和验证

- [Skill 工作流程](SKILL.md)涵盖材料阅读、内容规划、视觉设计、源码审查和浏览器验收。
- [模拟与可复用交互](references/simulation.md)适合定制布局和原生 HTML 场景。
- [结构化课件工具](references/pipeline.md)涵盖编译、教师编辑和可选的平台导师接口。
- [长材料与分章工作流](references/long-course.md)涵盖材料索引、章节预览和全课导出。
- [课例与评估](references/lessonworld.md)涵盖公开教学主题的本地课例、图形和对照方法。
