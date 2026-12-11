# Generate Interactive Lesson

通用的互动课件制作与修改 Skill。给它教学目标、题目、讲义或教材，可以制作一份可离线打开的 HTML 课件。提供已有的课件 HTML 或源文件和修改要求，也可以更新并验收现有课件。本地工具可以给教材建索引、把可复用的交互嵌入课件，并在浏览器里检查成品。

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

本地辅助脚本和测试使用 Node.js 24 或更高版本。安装 Chromium 后，可以在桌面、iPad 横屏和手机尺寸下检查离线课件，并模拟平板和手机触控。

```sh
npm ci
npx playwright install chromium
npm test
```

老师和学生用浏览器打开交付的 HTML。给长 PDF 建页码索引时，另外安装 Poppler 的 `pdftotext`。

## 制作和验证

- [Skill 工作流程](SKILL.md)涵盖材料阅读、内容规划、视觉设计、源码审查和浏览器验收。
- [模拟与可复用交互](references/simulation.md)适合定制布局和原生 HTML 场景。
- [长材料与分章工作流](references/long-course.md)涵盖材料索引、课程提纲与章节验收。
- [课件对照评估](references/lessonworld.md)说明如何用同一教学任务比较两个成品。
