#!/usr/bin/env python3
"""
faster-whisper 字幕识别脚本

用法:
  python transcribe_faster_whisper.py \
    --audio input.wav \
    --model medium \
    --language zh \
    --device cpu \
    --compute_type int8 \
    --output_srt output.srt \
    --output_json output_segments.json \
    --hotwords "修仙,训练,突破"
"""

import argparse
import json
import sys
from pathlib import Path


def ms_to_srt_time(ms: int) -> str:
    """毫秒转 SRT 时间格式"""
    hours = ms // 3600000
    minutes = (ms % 3600000) // 60000
    seconds = (ms % 60000) // 1000
    milliseconds = ms % 1000
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{milliseconds:03d}"


def transcribe(args):
    """执行语音识别"""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("ERROR: faster-whisper 未安装，请运行: pip install faster-whisper", file=sys.stderr)
        sys.exit(1)

    # 构建 initial_prompt
    initial_prompt = "以下是中文口播内容。"
    if args.hotwords:
        hotwords_list = [w.strip() for w in args.hotwords.split(",") if w.strip()]
        if hotwords_list:
            initial_prompt += f"可能包含这些词：{'、'.join(hotwords_list)}。请尽量准确识别这些词。"

    print(f"[ASR] 加载模型: {args.model}", file=sys.stderr)
    print(f"[ASR] 设备: {args.device}, 计算类型: {args.compute_type}", file=sys.stderr)
    print(f"[ASR] 语言: {args.language}", file=sys.stderr)
    if args.hotwords:
        print(f"[ASR] 热词: {args.hotwords}", file=sys.stderr)

    # 加载模型
    model = WhisperModel(
        args.model,
        device=args.device,
        compute_type=args.compute_type
    )

    print(f"[ASR] 开始识别: {args.audio}", file=sys.stderr)

    # 执行识别
    segments_iter, info = model.transcribe(
        args.audio,
        language=args.language,
        beam_size=5,
        vad_filter=True,
        vad_parameters={
            "min_silence_duration_ms": 500
        },
        initial_prompt=initial_prompt
    )

    print(f"[ASR] 检测到语言: {info.language} (概率: {info.language_probability:.2f})", file=sys.stderr)
    print(f"[ASR] 音频时长: {info.duration:.1f}s", file=sys.stderr)

    # 收集 segments
    segments = []
    for seg in segments_iter:
        segments.append({
            "id": len(segments) + 1,
            "start_ms": int(seg.start * 1000),
            "end_ms": int(seg.end * 1000),
            "text": seg.text.strip(),
            "avg_logprob": seg.avg_logprob,
            "no_speech_prob": seg.no_speech_prob,
            "compression_ratio": seg.compression_ratio
        })
        print(f"[ASR] Segment {len(segments)}: {seg.start:.1f}s-{seg.end:.1f}s: {seg.text.strip()[:50]}...", file=sys.stderr)

    print(f"[ASR] 识别完成，共 {len(segments)} 条字幕", file=sys.stderr)

    # 输出 SRT
    if args.output_srt:
        srt_path = Path(args.output_srt)
        srt_path.parent.mkdir(parents=True, exist_ok=True)

        with open(srt_path, "w", encoding="utf-8") as f:
            for i, seg in enumerate(segments, 1):
                start_time = ms_to_srt_time(seg["start_ms"])
                end_time = ms_to_srt_time(seg["end_ms"])
                f.write(f"{i}\n")
                f.write(f"{start_time} --> {end_time}\n")
                f.write(f"{seg['text']}\n\n")

        print(f"[ASR] SRT 已保存: {srt_path}", file=sys.stderr)

    # 输出 JSON
    if args.output_json:
        json_path = Path(args.output_json)
        json_path.parent.mkdir(parents=True, exist_ok=True)

        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(segments, f, ensure_ascii=False, indent=2)

        print(f"[ASR] JSON 已保存: {json_path}", file=sys.stderr)

    # 输出成功标记到 stdout
    print(json.dumps({
        "success": True,
        "segment_count": len(segments),
        "duration": info.duration,
        "language": info.language
    }))


def main():
    parser = argparse.ArgumentParser(description="faster-whisper 字幕识别")
    parser.add_argument("--audio", required=True, help="输入音频文件路径")
    parser.add_argument("--model", default="medium", help="模型名称或路径 (默认: medium)")
    parser.add_argument("--language", default="zh", help="语言代码 (默认: zh)")
    parser.add_argument("--device", default="cpu", help="设备: cpu 或 cuda (默认: cpu)")
    parser.add_argument("--compute_type", default="int8", help="计算类型: int8, float16, float32 (默认: int8)")
    parser.add_argument("--output_srt", help="输出 SRT 文件路径")
    parser.add_argument("--output_json", help="输出 JSON segments 文件路径")
    parser.add_argument("--hotwords", help="热词，逗号分隔")

    args = parser.parse_args()

    if not Path(args.audio).exists():
        print(f"ERROR: 音频文件不存在: {args.audio}", file=sys.stderr)
        sys.exit(1)

    transcribe(args)


if __name__ == "__main__":
    main()
