# 时间线程序监视器设计

## 目标

让预览画面、时间线播放头和项目时间保持一致，并提供专业剪辑高频使用的播放控制：空格播放、J/K/L shuttle、逐帧移动和帧级时间码。

## 时间语义

- `currentTimeMs` 始终表示项目时间线时间，不表示当前源素材时间。
- 程序监视器使用现有时间线合成计划中的 `videoItems` 解析当前视频片段。
- 时间线时间 `t` 命中半开区间 `[timeline.startMs, timeline.endMs)` 时，源时间为 `source.startMs + t - timeline.startMs`。
- 素材路径优先使用 `workingFiles.normalizedPath`，否则使用原始 `path`，与现有合成逻辑保持一致。
- 时间线空洞、素材缺失或到达项目末尾时显示黑场并停止播放，不回退到活动素材。
- 多个视频片段重叠时沿用合成计划顺序，首个命中的片段优先；真正的视频轨层叠属于后续独立能力。

## 播放程序解析

新增纯函数模块，负责：

1. 将 `ProjectFile` 转换为程序监视器可消费的视频项，并记录片段引用缺失素材的告警。
2. 根据时间线时间解析素材、片段和源时间。
3. 找到相邻片段，并区分连续切换、时间线空洞和项目结束。
4. 使用整数帧序号计算前后逐帧位置，避免连续浮点累积误差。
5. 计算 J/K/L 的下一个 shuttle 状态。

纯函数不访问 DOM、React 或 Zustand，便于独立测试和后续导出/代理预览复用。

## 播放器协议

`VideoPlayer` 接收完整的视频程序、项目时间、帧率和带递增序号的 transport command，而不是只接收单一素材路径。

Transport command 支持：

- `seek`：定位到指定项目时间。
- `toggle-play`：以 1 倍正向播放或暂停。
- `pause`：停止正向和反向播放。
- `shuttle-forward`：`1x -> 2x -> 4x` 循环提升；从反向切入时回到正向 1x。
- `shuttle-reverse`：`-1x -> -2x -> -4x` 循环提升；从正向切入时回到反向 1x。
- `step-frame`：暂停后移动一个绝对帧。

正向播放使用原生 `HTMLVideoElement.playbackRate`。浏览器不可靠支持负播放速率，反向播放使用定时器递减项目时间并执行绝对 seek。切换素材或卸载组件时必须清理反向定时器。

播放器通过当前片段的时间偏移把 `timeupdate` 转换回项目时间。跨连续片段时切换素材并保持播放；遇到空洞或结束时停止。外部 seek 与播放器回报在半帧容差内不重复写入，避免反馈循环。

## 快捷键

- `Space`：1 倍正向播放/暂停。
- `J`：反向 1/2/4 倍 shuttle。
- `K`：暂停。
- `L`：正向 1/2/4 倍 shuttle。
- `ArrowLeft` / `ArrowRight`：暂停并前后移动一帧。

快捷键在 `input`、`textarea`、`select` 和可编辑元素中不触发。带 `Ctrl`、`Alt` 或 `Meta` 的组合键不触发，`event.repeat` 不重复改变 shuttle 档位。手动 transport 会结束产品片段预览，避免两套播放状态竞争。

## 时间码与时间线坐标

- 时间线显示当前时间和总时长，格式为非丢帧 `HH:MM:SS:FF`。
- 24、25、29.97、30 和 60 fps 使用实际帧率计算时间，帧字段使用最接近的名义整数帧率显示。
- 播放头、标记和片段使用轨道标签 gutter 之后的同一时间坐标区域。
- 100%、200% 和 400% 缩放及横向滚动后仍保持对齐。

## 组件边界

- `src/shared/timeline-playback.ts`：视频程序解析、帧步进和 shuttle 纯函数。
- `src/shared/timecode.ts`：帧级时间码格式化和名义帧率换算。
- `src/renderer/src/components/VideoPlayer.tsx`：媒体元素控制、素材切换和正反向 transport。
- `src/renderer/src/components/PreviewWorkspace.tsx`：程序监视器数据透传和黑场状态。
- `src/renderer/src/components/Timeline.tsx`：帧时间码和统一时间坐标。
- `src/renderer/src/App.tsx`：唯一的全局快捷键和跨组件集成入口。

## 并行所有权

1. 解析智能体独占新 shared 模块及其测试。
2. 播放器智能体独占 `VideoPlayer`、`PreviewWorkspace` 和新播放器测试。
3. 时间线智能体独占时间码纯函数、`Timeline` 和对应测试。
4. 集成智能体在前三项完成后独占 `App` 和应用集成测试。

J/K/L 和逐帧不能拆给两个同时修改 `VideoPlayer` 的智能体；多个智能体也不能并行修改 `App` 快捷键。

## 错误与边界

- 无视频程序：显示“暂无可预览画面”，transport 不抛异常。
- 片段引用的素材不存在：构建播放程序时记录告警，命中该区间时显示黑场并通过状态回调报告缺失素材。
- seek 小于 0 或大于项目时长：钳制到合法边界。
- 帧率无效：回退到 30 fps。
- `play()` Promise 被拒绝：停止播放并向状态栏报告失败。
- 产品片段预览原有开始、结束和暂停行为必须保留。

## 验证

- 纯函数测试：源时间偏移、边界、空洞、多素材切换、标准化路径、帧步进和 shuttle 状态。
- 播放器测试：外部 seek、timeupdate 回写、正向倍速、反向定时器、素材切换、清理和播放失败。
- 时间线测试：帧时间码以及缩放/滚动下的统一坐标结构。
- App 测试：Space、J/K/L、逐帧、编辑字段保护、组合键保护和产品预览取消。
- 真实 Electron 视频验证：播放、跨片段、反向、逐帧和画面时间变化。
- 完整运行 `npm test`、`npm run typecheck`、`npm run build` 和仓库可用的 Electron E2E。

## 非目标

本阶段不实现 I/O 入出点、范围导出、反向音频、视频轨层叠、磁性拖拽、代理生成或转场实时预览。I/O 将在程序监视器时间语义稳定后作为下一独立规格实现。
