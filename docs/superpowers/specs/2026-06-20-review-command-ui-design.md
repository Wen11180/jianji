# 审片指挥台 UI 重设计规格

日期：2026-06-20  
状态：设计已批准，等待规格审核  
视觉方向：方案 3「审片指挥台」

## 1. 目标

将现有 Electron/React 视频剪辑器从浅色三栏面板堆叠布局，重构为面向高频审片和时间线操作的暗色桌面工作台。

完成后应满足：

- 预览和当前任务检查器并排显示。
- 时间线横跨主工作区，获得尽可能大的水平空间。
- AI、字幕、音频和输出集中在单一右侧检查器中。
- 素材与项目级入口位于左侧工具轨和按需展开的抽屉中。
- 成品片段以紧凑摘要条呈现，并可展开执行完整操作。
- 所有现有业务能力、store 状态、IPC 契约和项目文件格式保持兼容。
- 在 `1100x720` 至 `1920x1080` 的桌面窗口中保持可用、无重叠和无不可达操作。

视觉参考：

`/.superpowers/brainstorm/26828-1781835802/content/focused-cockpit-refinements.html` 中 `data-choice="review-command"` 的方案。

## 2. 非目标

本次不包含：

- 新增 AI 模型、评分、置信度或分析算法。
- 新增拖拽修剪、素材拖放、转场拖拽等时间线能力。
- 新增数值渲染进度；继续使用现有 `pending/rendering/done/failed` 状态。
- 修改项目文件结构、共享类型、分析模块或 Electron IPC。
- 建立通用主题系统、设计组件库或移动端布局。
- 重构与本次 UI 无关的业务代码。

## 3. 核心设计决策

### 3.1 布局外壳重排，业务状态零迁移

顶层布局改为：

```text
App
├─ Toolbar
├─ ReviewCommandLayout
│  ├─ WorkspaceRail
│  ├─ WorkspaceDrawer
│  ├─ PreviewWorkspace
│  ├─ InspectorDock
│  ├─ Timeline
│  └─ ProductClipTray
└─ StatusBar
```

`ReviewCommandLayout` 只负责区域几何关系和显隐控制。现有业务面板继续通过当前 props、store actions 和 IPC 工作。

### 3.2 消除重复导航

左侧工具轨只提供项目级入口：

- 素材
- 项目

右侧检查器独占任务级入口：

- AI
- 字幕
- 音频
- 输出

不在工具轨和检查器中重复 AI、字幕、音频、输出入口。

### 3.3 不卸载工作面板

检查器标签切换时，各面板保持挂载，通过 `hidden`、`inert` 和 `aria-hidden` 控制可见性及交互性。

这样可保留：

- 字幕编辑草稿。
- 视频加载和播放状态。
- 时间线缩放、吸附和滚动位置。
- 面板内部滚动位置。
- 运行中的任务状态。

隐藏面板不得接收焦点、键盘快捷键或 Delete 操作。

### 3.4 AI 操作按结果去向分组

AI 标签内明确分为：

1. **应用到时间线**
   - `SmartEditPanel`
   - `ClipAdvisorPanel`
2. **加入成品片段**
   - `AiRecommendationsPanel`

不使用含义模糊的统一“应用所选”。首个实现继续使用现有单条、全部应用和拒绝操作，不增加推荐勾选草稿状态。

### 3.5 导出对象必须显式

顶部导出命令不得根据已有成品片段隐式改变目标。

导出菜单提供：

- 导出当前时间线
- 导出已完成成品片段（显示数量）

两项均复用现有导出实现，仅将目标选择显式化。

## 4. 布局规格

### 4.1 应用框架

```css
grid-template-rows: 42px minmax(0, 1fr) 24px;
```

分别对应：

- 顶部工具栏
- 主工作区
- 状态栏

### 4.2 主工作区

```css
grid-template-columns: 52px minmax(0, 1fr) clamp(288px, 22vw, 320px);
grid-template-rows: minmax(300px, 1fr) clamp(220px, 30vh, 300px) 31px;
```

成品托盘展开时使用：

```css
grid-template-rows: minmax(240px, 1fr) minmax(190px, 26vh) 176px;
```

展开态降低预览和时间线的最小高度，确保 `1100x720` 窗口仍无裁切；托盘收起后恢复默认行约束。

区域规则：

- 工具轨跨全部工作区行。
- 预览位于中央首行。
- 检查器位于右侧首行。
- 时间线使用 `grid-column: 2 / 4`。
- 成品片段摘要条使用 `grid-column: 2 / 4`。
- 工作区抽屉从工具轨右侧展开，并根据入口显示素材或项目内容；不得挤压时间线宽度。

### 4.3 滚动规则

- 应用根节点不纵向滚动。
- 检查器面板独立纵向滚动。
- 时间线独立水平和纵向滚动。
- 时间尺固定在时间线顶部，轨道标题固定在左侧。
- 成品片段摘要条只允许水平滚动。
- 工作区抽屉独立纵向滚动。
- 低于 `1100px` 的 Web 调试窗口显示根级水平滚动，不裁切控件。

### 4.4 窗口范围

- 最小窗口：`1100x720`
- 默认检查窗口：`1360x860`
- 视觉参考窗口：`1440x1024`
- 宽屏检查窗口：`1920x1080`

本次不提供移动端或纵向堆叠布局。

## 5. 视觉系统

### 5.1 颜色

| Token | 值 | 用途 |
|---|---|---|
| `--ui-canvas` | `#090B0F` | 应用背景 |
| `--ui-rail` | `#0E1218` | 工具轨和状态栏 |
| `--ui-panel` | `#121720` | 检查器、抽屉、时间线 |
| `--ui-control` | `#171C24` | 控件背景 |
| `--ui-hover` | `#1D2430` | 悬停背景 |
| `--ui-border-subtle` | `#242933` | 区域分隔 |
| `--ui-border-control` | `#2D3440` | 控件边界 |
| `--ui-text-primary` | `#F3F4F6` | 主文本 |
| `--ui-text-secondary` | `#C7CED8` | 次级文本 |
| `--ui-text-muted` | `#8993A3` | 元数据 |
| `--ui-text-disabled` | `#667085` | 禁用文本 |
| `--ui-accent` | `#22D3EE` | 选中、播放头、主命令 |
| `--ui-accent-soft` | `#15303A` | 选中背景 |
| `--ui-on-accent` | `#071015` | 强调按钮文字 |
| `--ui-success` | `#4ADE80` | 成功 |
| `--ui-warning` | `#FBBF24` | 警告 |
| `--ui-danger` | `#F87171` | 错误和拒绝 |

这些变量定义在 `styles.css`，组件继续使用 Tailwind 任意值类，不重写 Tailwind theme。

### 5.2 字体和尺寸

- 元数据：`11px / 16px`
- 控件文字：`12px / 16px`
- 面板标题：`13px / 18px`
- 正文：`14px / 20px`
- 页面标题：`16px / 22px`
- 时间码：等宽字体
- 工具轨按钮：`40x40px`
- 普通图标按钮：建议 `32x32px`，最小点击目标不得低于 `24x24px`

字体沿用 Inter、Microsoft YaHei、Segoe UI 回退栈。字距为 `0`。

### 5.3 圆角和阴影

- 时间线片段：`2px`
- 小型浮层：`3px`
- 控件：`4px`
- 面板：`6px`
- 模态框上限：`8px`
- 工作区不使用装饰性阴影。
- 仅弹出菜单和浮层允许 `0 8px 24px rgb(0 0 0 / 32%)`。

## 6. 组件设计

### 6.1 `ReviewCommandLayout`

职责：

- 渲染主工作区 grid。
- 渲染工具轨。
- 控制工作区抽屉和成品托盘显隐。
- 为预览、检查器、时间线和成品片段提供稳定插槽。

不负责：

- 读取或修改项目业务状态。
- 调用分析、导出、字幕或时间线动作。

### 6.2 `InspectorDock`

职责：

- 渲染 AI、字幕、音频、输出标签。
- 维护 tablist、tab、tabpanel 的 ARIA 关系。
- 使用 `hidden`、`inert`、`aria-hidden` 切换面板。
- 显示来源于真实数据的徽标数量。

面板映射：

| 标签 | 内容 |
|---|---|
| AI | `SmartEditPanel`、`ClipAdvisorPanel`、`AiRecommendationsPanel` |
| 字幕 | `SubtitleEditor` |
| 音频 | `AudioAnalysisPanel` |
| 输出 | `ProjectPanel(view="output")`、`TaskCenter` |

### 6.3 `ProjectPanel`

增加 `view` 属性：

- `assets`：媒体导入、媒体列表和当前素材。
- `project`：项目信息、机位映射和项目级设置入口。
- `output`：模板、画面比例、平台、性能、安全框、转场、字幕开关、导出历史。

不拆分现有业务回调，不移动数据所有权。

### 6.4 `PreviewWorkspace`

- 去除固定 `52vh`。
- 使用 `h-full min-h-0` 服从 grid。
- 保留现有视频播放器、空态、错误状态和回调。
- 允许显示真实的当前素材名称、时间码和当前字幕，不制造额外数据。

### 6.5 `Timeline`

- 去除固定 `288px` 外层高度。
- 填满分配的 grid 行。
- 保留现有定位、选择、锁定、分割、标记、缩放和吸附。
- 不添加拖拽把手或虚构编辑能力。

### 6.6 `ProductClipList`

增加紧凑横向模式：

- 折叠时显示片段名称、时长和真实状态摘要。
- 展开时保留预览、渲染、重试、下载和删除。
- 不显示模型中不存在的数值进度。

### 6.7 `Toolbar`

- 压缩视觉密度，但保留导入、打开、保存、分析、字幕、导入 SRT、撤销、重做、快捷键和导出入口。
- 项目名过长时截断，不允许工具栏换行。
- 导出改为显式目标菜单。
- 禁用原因不能仅依赖 `title`；必须在可访问文本或邻近状态中表达。

### 6.8 `StatusBar`

- 永久可见。
- 增加 `role="status"` 和 `aria-live="polite"`。
- 错误状态使用 `role="alert"`。
- 保留自动保存、任务摘要和片段数量信息。

## 7. 状态和数据流

仅新增三个 App 层本地 UI 状态：

```ts
type InspectorTab = 'ai' | 'subtitles' | 'audio' | 'output'

const [activeInspectorTab, setActiveInspectorTab] = useState<InspectorTab>('ai')
const [activeWorkspaceDrawer, setActiveWorkspaceDrawer] = useState<'assets' | 'project' | null>(null)
const [outputTrayExpanded, setOutputTrayExpanded] = useState(false)
```

这些状态：

- 不进入 Zustand。
- 不写入项目文件。
- 不触发业务动作。
- 不改变当前素材、播放头、时间线选择或任务状态。

主要数据流保持不变：

```text
导入 -> runTask -> IPC 探测/预处理 -> addMedia -> Preview/Timeline
分析 -> 音频/静音/镜头 -> audioAnalysis/suggestions -> recommendations/smartEdit
播放或点击时间线 -> setCurrentTime -> VideoPlayer 与播放头同步
AI 操作 -> applySmartEditPlan/applySuggestions/addProductClip -> project/timeline
导出 -> preflight -> IPC export -> recordExportHistory -> task/status/output
```

## 8. 空态、错误和任务状态

UI 必须区分：

- 无素材。
- 素材预处理失败。
- 视频加载中。
- 视频解码失败。
- 未生成字幕。
- 字幕识别质量低。
- 尚未分析。
- 分析排队。
- 分析运行中。
- 分析无结果。
- 分析失败。
- 音频分析为空或失败。
- 任务排队、运行、取消中、已取消、完成、失败。
- 成品待渲染、渲染中、完成、失败。
- 导出预检失败、取消、运行、完成。
- 导出历史为空。

优先级规则：

1. 错误状态优先于加载状态。
2. 运行状态优先于普通空态。
3. 空态必须说明下一步可执行动作。
4. 失败任务必须在输出标签中可查看，不只显示一行截断摘要。
5. 任务折叠或切换标签后必须继续运行。

## 9. 可访问性

- 标签使用 `role="tablist"`、`role="tab"`、`role="tabpanel"`。
- 标签提供 `aria-selected`，面板通过 id 关联。
- 抽屉和成品托盘按钮提供 `aria-expanded`、`aria-controls`。
- 选项型按钮提供 `aria-pressed`。
- 所有交互控件支持 Tab、Enter 和 Space。
- 焦点样式：`2px solid #67E8F9`，并使用 `2px #090B0F` offset。
- 普通文字对比度至少 `4.5:1`。
- 图标、状态指示和控件边界对比度至少 `3:1`。
- 不只依赖颜色表达选中、警告或错误。
- 保留现有 `Ctrl+O/S/E/B/Z/Y` 和 Delete 行为。
- 输入框和可编辑区域聚焦时，Delete 与时间线快捷键不得误触发。

## 10. 测试设计

### 10.1 单元和组件测试

更新或新增：

1. 检查器标签测试
   - 默认 AI 标签激活。
   - 四个标签可切换。
   - `aria-selected` 正确。
   - 非活动面板不可见且不可交互。
2. 工作区抽屉测试
   - 素材和项目抽屉可分别打开和关闭。
   - 同一时间只显示一个抽屉视图。
   - 导航本身不改变当前素材。
   - 选择具体素材继续调用现有动作。
3. 成品托盘测试
   - 可展开和折叠。
   - 片段状态不丢失。
   - 展开后现有操作继续可用。
4. 状态保持测试
   - 切换检查器标签不改变播放头或选中片段。
   - 字幕草稿和时间线缩放状态保留。
5. AI 操作文案测试
   - “应用到时间线”和“加入成品片段”清晰分组。
6. 导出目标测试
   - 当前时间线与已完成成品片段目标显式可选。

现有 Timeline、字幕、音频、AI 推荐、自动保存和导出业务测试继续保留，不重复测试相同回调。

### 10.2 Electron E2E

扩展 smoke 测试：

- 工具轨、预览、检查器、时间线、成品托盘和状态栏均存在且尺寸非零。
- 四个标签可切换。
- 素材和项目抽屉可分别打开和关闭。
- 成品托盘可展开和折叠。
- 时间线横跨预览和检查器区域。
- 关键控件无重叠或裁切。

### 10.3 视觉验证

在以下窗口验证截图和交互：

- `1100x720`
- `1360x860`
- `1440x1024`
- `1920x1080`

每个窗口检查：

- 工具栏文本和按钮不换行或溢出。
- 预览与检查器比例稳定。
- 时间线轨道标签、时间尺、播放头和片段不重叠。
- 检查器内部滚动正确。
- 成品托盘不改变时间线宽度。
- 文本、图标和状态颜色可辨认。
- 外部图片或字体加载失败不会破坏布局。

### 10.4 必须通过的命令

```powershell
npm test
npm run typecheck
npm run build
npm run test:e2e
npm run test:e2e:export
```

## 11. 预计文件范围

新增：

- `src/renderer/src/components/ReviewCommandLayout.tsx`
- `src/renderer/src/components/InspectorDock.tsx`

预计修改：

- `src/renderer/src/App.tsx`
- `src/renderer/src/styles.css`
- `src/renderer/src/components/Toolbar.tsx`
- `src/renderer/src/components/ProjectPanel.tsx`
- `src/renderer/src/components/PreviewWorkspace.tsx`
- `src/renderer/src/components/Timeline.tsx`
- `src/renderer/src/components/ProductClipList.tsx`
- `src/renderer/src/components/AiRecommendationsPanel.tsx`
- `src/renderer/src/components/StatusBar.tsx`
- `tests/unit/app-layout.test.tsx`
- 与被修改组件直接相关的现有测试
- `tests/e2e/smoke.spec.ts`

应保持不变：

- `src/renderer/src/store/editor-store.ts`
- `src/shared/types.ts`
- `src/shared/` 下的分析、项目和导出模块
- Electron main/preload IPC 契约

如果实现中必须修改这些保持不变的区域，应先停止并重新评审设计范围。

## 12. 验收标准

1. 应用首次打开即显示暗色审片指挥台。
2. 预览和检查器并排，时间线横跨主工作区。
3. 素材和项目入口只在工具轨出现。
4. AI、字幕、音频和输出只在检查器标签出现。
5. AI 对时间线和成品片段的操作语义明确分离。
6. 导出目标必须由用户显式选择。
7. 切换标签、抽屉和托盘不改变业务状态。
8. 成品托盘保留所有现有片段操作和真实状态。
9. 所有现有业务能力可达，不因视觉精简而丢失。
10. 最小窗口无重叠、裁切或不可达控件。
11. 键盘导航、焦点状态和 ARIA 契约符合本规格。
12. 所有必需测试、类型检查、构建和 E2E 命令通过。
