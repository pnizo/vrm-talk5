#!/usr/bin/env python3
"""
VRM Talk 4 - シナリオ動画音声合成ツール

ZIPファイルから動画・音声・タイミングファイルを展開し、音声付き動画を生成します。

使用方法:
    python auto_merge_video_audio.py [ZIPファイルパス]

例:
    python auto_merge_video_audio.py scenario.zip
    python auto_merge_video_audio.py vrm-talk4-scenario-*.zip

必要なライブラリ:
    pip install ffmpeg-python

ファイル構成（ZIPまたは現在のディレクトリ）:
    scenario_video.mp4   : 音声なし動画ファイル
    timing.json          : 音声タイミング情報
    audio/              : 音声ファイルフォルダ
    scenario.json       : 元のシナリオファイル
"""

import os
import json
import tempfile
import shutil
import zipfile
import glob
import sys
import argparse
import subprocess
from pathlib import Path


def extract_zip_file(zip_file_path):
    """ZIPファイルを一時ディレクトリに展開"""
    print(f"📦 ZIPファイル展開: {zip_file_path}")
    
    # 一時ディレクトリを作成
    temp_dir = tempfile.mkdtemp(prefix="vrm_talk4_")
    
    try:
        with zipfile.ZipFile(zip_file_path, 'r') as zip_ref:
            zip_ref.extractall(temp_dir)
        
        # 展開されたファイル数を確認
        extracted_files = list(Path(temp_dir).rglob("*"))
        file_count = len([f for f in extracted_files if f.is_file()])
        
        print(f"✅ ZIPファイル展開完了: {file_count} ファイル")
        print(f"🗂️ 展開先: {temp_dir}")
        
        return Path(temp_dir)
        
    except Exception as e:
        print(f"❌ ZIPファイル展開エラー: {e}")
        shutil.rmtree(temp_dir)
        return None


def find_project_files(base_dir):
    """プロジェクトファイルを検索"""
    base_path = Path(base_dir)
    
    # 必要なファイルを検索
    video_file = None
    timing_file = None
    audio_dir = None
    sound_dir = None
    
    # 動画ファイルを検索
    for pattern in ["scenario_video.mp4", "scenario_video.webm", "*.mp4", "*.webm"]:
        matches = list(base_path.glob(pattern))
        if matches:
            video_file = matches[0]
            break
    
    # タイミングファイルを検索
    for pattern in ["timing.json", "scenario_timing.json", "*timing*.json"]:
        matches = list(base_path.glob(pattern))
        if matches:
            timing_file = matches[0]
            break
    
    # 音声ディレクトリを検索
    for dir_name in ["audio", "sounds", "wav"]:
        audio_path = base_path / dir_name
        if audio_path.is_dir():
            audio_dir = audio_path
            break
    
    # SEディレクトリを検索
    for dir_name in ["sound", "se", "effects"]:
        sound_path = base_path / dir_name
        if sound_path.is_dir():
            sound_dir = sound_path
            break
    
    return video_file, timing_file, audio_dir, sound_dir


def load_timing_data(timing_file):
    """タイミングJSONファイルを読み込み"""
    with open(timing_file, 'r', encoding='utf-8') as f:
        data = json.load(f)
    return data


def create_silent_audio(duration_seconds, output_path):
    """無音音声ファイルを作成"""
    cmd = [
        'ffmpeg', '-y',
        '-f', 'lavfi',
        '-i', f'anullsrc=channel_layout=mono:sample_rate=44100',
        '-t', str(duration_seconds),
        '-c:a', 'pcm_s16le',
        str(output_path)
    ]
    
    result = subprocess.run(cmd, capture_output=True)
    return result.returncode == 0


def merge_audio_timeline(timing_data, audio_dir, sound_dir, temp_dir, bgm_file=None, bgm_volume=0.3):
    """音声ファイル、SEファイル、BGMをタイムラインに合成"""
    print("🎵 音声タイムライン作成...")
    
    # 最大時間を計算
    max_time = 0
    audio_timings = timing_data.get('audioTimings', [])
    sound_timings = timing_data.get('soundEffectTimings', [])
    
    for audio_timing in audio_timings:
        start_time = audio_timing.get('startTime', 0)
        duration = audio_timing.get('duration', 2.0)
        
        # startTime + duration + 1秒の余裕
        end_time = start_time + duration + 1.0
        max_time = max(max_time, end_time)
    
    # SE音声の最大時間も計算
    for sound_timing in sound_timings:
        start_time = sound_timing.get('startTime', 0)
        # SEの長さは推定（通常短いので2秒とする）
        duration = 2.0
        end_time = start_time + duration + 1.0
        max_time = max(max_time, end_time)
    
    # 余裕を持って3秒追加
    total_duration = max_time + 3.0
    print(f"📺 推定動画長: {total_duration:.2f}秒")
    
    # BGMファイルの処理
    bgm_processed = None
    if bgm_file and Path(bgm_file).exists():
        print(f"🎶 BGM処理中: {bgm_file} (音量: {bgm_volume})")
        bgm_processed = temp_dir / "bgm_looped.wav"
        
        # BGMをループして必要な長さまで延長
        bgm_cmd = [
            'ffmpeg', '-y',
            '-stream_loop', '-1',  # 無限ループ
            '-i', str(bgm_file),
            '-t', str(total_duration),  # 必要な長さで切る
            '-af', f'volume={bgm_volume}',  # 音量調整
            '-c:a', 'pcm_s16le',
            str(bgm_processed)
        ]
        
        bgm_result = subprocess.run(bgm_cmd, capture_output=True, text=True)
        if bgm_result.returncode != 0:
            print(f"⚠️ BGM処理失敗: {bgm_result.stderr}")
            bgm_processed = None
        else:
            print(f"✅ BGMループ処理完了: {total_duration:.2f}秒")
    elif bgm_file:
        print(f"⚠️ BGMファイルが見つかりません: {bgm_file}")
    
    # 無音ベースファイルを作成
    silent_audio = temp_dir / "silent_base.wav"
    if not create_silent_audio(total_duration, silent_audio):
        print("❌ 無音音声作成失敗")
        return None
    
    # FFmpegコマンドを構築
    cmd = ['ffmpeg', '-y']
    
    # ベース無音音声を追加
    cmd.extend(['-i', str(silent_audio)])
    
    # BGMがある場合は追加
    bgm_input_index = 1 if bgm_processed else None
    if bgm_processed:
        cmd.extend(['-i', str(bgm_processed)])
    
    # 各音声ファイルを追加
    audio_inputs = []
    filter_parts = []
    
    audio_timings = timing_data.get('audioTimings', [])
    sound_timings = timing_data.get('soundEffectTimings', [])
    
    # 入力インデックスの基準値（無音ベース=0, BGM=1）
    next_input_index = 2 if bgm_processed else 1
    
    # 音声ファイルを処理
    for i, audio_timing in enumerate(audio_timings):
        audio_filename = audio_timing.get('audioFile', f"scene_{i}.wav")
        audio_path = audio_dir / audio_filename
        
        if not audio_path.exists():
            print(f"⚠️ 音声ファイル未発見: {audio_filename}")
            continue
        
        start_time = audio_timing.get('startTime', 0)
        print(f"🎤 シーン{i+1}: {start_time:.2f}秒 - {audio_filename}")
        
        cmd.extend(['-i', str(audio_path)])
        input_index = next_input_index + len(audio_inputs)
        audio_inputs.append(input_index)
        
        # 遅延フィルターを追加
        delay_ms = int(start_time * 1000)
        filter_parts.append(f"[{input_index}]adelay={delay_ms}|{delay_ms}[delayed{i}]")
    
    # SEファイルを処理
    se_offset = len(audio_inputs)
    if sound_dir:
        for i, sound_timing in enumerate(sound_timings):
            sound_filename = sound_timing.get('soundFile', f"se_{i}.wav")
            sound_path = sound_dir / sound_filename
            
            if not sound_path.exists():
                print(f"⚠️ SE音声ファイル未発見: {sound_filename}")
                continue
            
            start_time = sound_timing.get('startTime', 0)
            volume_scale = sound_timing.get('volumeScale', 1.0)
            print(f"🔊 SE{i+1}: {start_time:.2f}秒 - {sound_filename} (vol: {volume_scale})")
            
            cmd.extend(['-i', str(sound_path)])
            input_index = next_input_index + len(audio_inputs)
            audio_inputs.append(input_index)
            
            # 遅延フィルターと音量調整を追加
            delay_ms = int(start_time * 1000)
            if volume_scale != 1.0:
                filter_parts.append(f"[{input_index}]volume={volume_scale},adelay={delay_ms}|{delay_ms}[se_delayed{i}]")
            else:
                filter_parts.append(f"[{input_index}]adelay={delay_ms}|{delay_ms}[se_delayed{i}]")
    
    if not audio_inputs:
        print("⚠️ 有効な音声ファイルがありません")
        return str(silent_audio)
    
    # 音声をミックス（音量補正付き）
    mix_inputs = "[0]"  # 無音ベース
    
    # BGMを追加
    if bgm_processed:
        mix_inputs += f"[{bgm_input_index}]"
    
    # 音声ファイルを追加
    voice_count = len(audio_timings)
    for i in range(voice_count):
        mix_inputs += f"[delayed{i}]"
    
    # SEファイルを追加
    se_count = len([s for s in sound_timings if sound_dir and (sound_dir / s.get('soundFile', '')).exists()])
    for i in range(se_count):
        mix_inputs += f"[se_delayed{i}]"
    
    # amixで音声数+1（無音ベース含む）+BGM分の逆数で音量が下がるので、その分補正
    bgm_count = 1 if bgm_processed else 0
    total_inputs = len(audio_inputs) + 1 + bgm_count  # 音声 + 無音ベース + BGM
    volume_boost = total_inputs  # N個の入力があると1/Nになるので、N倍で補正
    
    filter_parts.append(f"{mix_inputs}amix=inputs={total_inputs}:duration=longest,volume={volume_boost}")
    
    # フィルターを追加
    cmd.extend(['-filter_complex', ';'.join(filter_parts)])
    cmd.extend(['-ac', '1'])  # モノラル
    
    # 出力ファイル
    final_audio = temp_dir / "merged_audio.wav"
    cmd.append(str(final_audio))
    
    bgm_info = f", BGM: {bgm_volume}" if bgm_processed else ""
    print(f"🔧 音声合成実行中... (音声: {voice_count}個, SE: {se_count}個{bgm_info}, 合計入力: {total_inputs}, 音量補正: x{volume_boost})")
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✅ 音声合成完了: {final_audio}")
            return str(final_audio)
        else:
            print(f"❌ 音声合成失敗: {result.stderr}")
            return None
    except Exception as e:
        print(f"❌ 音声合成エラー: {e}")
        return None


def normalize_video(input_video, output_video, temp_dir):
    """Pass 1: Normalize input video to fix timestamps and format"""
    print("🔧 Pass 1: 動画の正規化...")
    
    cmd = [
        'ffmpeg', '-y',
        '-fflags', '+genpts',  # Generate presentation timestamps
        '-i', str(input_video),
        '-c:v', 'copy',  # Copy video stream without re-encoding
        '-avoid_negative_ts', 'make_zero',  # Handle timestamp issues
        '-fflags', '+flush_packets',  # Ensure proper packet flushing
        '-f', 'webm',  # Ensure WebM format
        str(output_video)
    ]
    
    print(f"🔧 正規化コマンド: {' '.join(cmd)}")
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✅ 動画正規化完了: {output_video}")
            return True
        else:
            print(f"❌ 動画正規化失敗: {result.stderr}")
            return False
    except Exception as e:
        print(f"❌ 動画正規化エラー: {e}")
        return False


def merge_video_audio(video_file, audio_file, output_file, temp_dir):
    """動画と音声を合成 (2-pass processing)"""
    print("🎬 動画と音声の合成 (2パス処理)...")
    
    # Check audio file before processing
    print(f"🔍 音声ファイル確認: {audio_file}")
    if not Path(audio_file).exists():
        print(f"❌ 音声ファイルが存在しません: {audio_file}")
        return False
    
    audio_size = Path(audio_file).stat().st_size
    print(f"📏 音声ファイルサイズ: {audio_size} bytes")
    
    # Check audio file with ffprobe - including volume analysis
    try:
        # Check basic audio info
        probe_cmd = ['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(audio_file)]
        result = subprocess.run(probe_cmd, capture_output=True, text=True)
        if result.returncode == 0:
            duration = float(result.stdout.strip())
            print(f"🎵 音声ファイル長: {duration:.2f}秒")
        
        # Check audio volume levels
        volume_cmd = ['ffmpeg', '-i', str(audio_file), '-af', 'volumedetect', '-f', 'null', '/dev/null']
        volume_result = subprocess.run(volume_cmd, capture_output=True, text=True, timeout=30)
        if volume_result.returncode == 0:
            # Parse volume detection output
            stderr_lines = volume_result.stderr.split('\n')
            for line in stderr_lines:
                if 'mean_volume:' in line or 'max_volume:' in line:
                    print(f"📊 {line.strip()}")
        else:
            print(f"⚠️ 音声ボリューム解析失敗")
            
    except Exception as e:
        print(f"⚠️ 音声ファイル確認エラー: {e}")
    
    # Pass 1: Normalize input video
    normalized_video = temp_dir / "normalized_video.webm"
    if not normalize_video(video_file, normalized_video, temp_dir):
        return False
    
    # Pass 2: Merge with audio and create seekable WebM
    print("🔧 Pass 2: 音声合成とシーク可能WebM作成...")
    
    # Original MP4 H.264 output (commented for easy revert)
    # cmd = [
    #     'ffmpeg', '-y',
    #     '-i', str(normalized_video),
    #     '-i', str(audio_file),
    #     '-c:v', 'libx264',
    #     '-c:a', 'aac',
    #     '-map', '0:v:0',
    #     '-map', '1:a:0',
    #     '-shortest',
    #     str(output_file)
    # ]
    
    # Copy video stream and only encode audio - much faster and smaller file
    cmd = [
        'ffmpeg', '-y', '-v', 'verbose',  # Add verbose output for debugging
        '-i', str(normalized_video),
        '-i', str(audio_file),
        '-c:v', 'copy',  # Copy video stream without re-encoding
        '-c:a', 'libvorbis',  # Only encode audio
        '-q:a', '4',  # Medium-high quality audio
        '-ar', '44100',  # Use original sample rate from merged audio
        '-ac', '1',  # Keep mono to match input
        '-map', '0:v:0',  # Copy video from input 0
        '-map', '1:a:0',  # Add audio from input 1
        '-f', 'webm',  # Output format
        '-cluster_size_limit', '2M',  # Seekable WebM settings
        '-cluster_time_limit', '5100',
        '-reserve_index_space', '50k',
        '-af', 'volume=1.0',  # Normal volume (corrected at mix stage)
        '-shortest',
        str(output_file)
    ]
    
    print(f"🔧 合成コマンド: {' '.join(cmd)}")
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✅ 動画合成完了: {output_file}")
            
            # Check output file audio
            if Path(output_file).exists():
                try:
                    probe_cmd = ['ffprobe', '-v', 'quiet', '-show_entries', 'stream=codec_type,codec_name', '-of', 'csv=p=0', str(output_file)]
                    probe_result = subprocess.run(probe_cmd, capture_output=True, text=True)
                    if probe_result.returncode == 0:
                        streams = probe_result.stdout.strip().split('\n')
                        print(f"🔍 出力ファイルのストリーム:")
                        for i, stream in enumerate(streams):
                            print(f"  Stream {i}: {stream}")
                        
                        # Check audio stream specifically
                        audio_probe_cmd = ['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-select_streams', 'a:0', '-of', 'csv=p=0', str(output_file)]
                        audio_result = subprocess.run(audio_probe_cmd, capture_output=True, text=True)
                        if audio_result.returncode == 0 and audio_result.stdout.strip():
                            audio_duration = float(audio_result.stdout.strip())
                            print(f"🎵 出力ファイルの音声長: {audio_duration:.2f}秒")
                        else:
                            print("⚠️ 出力ファイルに音声ストリームが見つかりません")
                            
                except Exception as probe_error:
                    print(f"⚠️ 出力ファイル確認エラー: {probe_error}")
            
            return True
        else:
            print(f"❌ 動画合成失敗:")
            print(f"STDOUT: {result.stdout}")
            print(f"STDERR: {result.stderr}")
            print(f"🔧 実行したコマンド: {' '.join(cmd)}")
            return False
    except Exception as e:
        print(f"❌ 動画合成エラー: {e}")
        return False


def generate_output_filename(zip_file_path):
    """ZIPファイル名から出力ファイル名を生成"""
    zip_path = Path(zip_file_path)
    zip_name = zip_path.stem
    
    # 出力ファイル名を生成 (WebM format)
    # output_name = f"{zip_name}_merged.mp4"  # Original MP4
    output_name = f"{zip_name}_merged.webm"   # WebM VP9
    output_path = zip_path.parent / output_name
    
    return str(output_path)


def main():
    parser = argparse.ArgumentParser(
        description='VRM Talk 4 シナリオ動画音声合成ツール',
        formatter_class=argparse.RawDescriptionHelpFormatter
    )
    
    parser.add_argument('zip_file', nargs='?', help='シナリオZIPファイル')
    parser.add_argument('-o', '--output', help='出力動画ファイル')
    parser.add_argument('--bgm', help='BGMファイルパス')
    parser.add_argument('--bgm-volume', type=float, default=0.3, help='BGM音量 (0.0-1.0, デフォルト: 0.3)')
    
    args = parser.parse_args()
    
    # ZIPファイルを指定または自動検出
    zip_file = args.zip_file
    if not zip_file:
        # 現在ディレクトリからZIPファイルを検索
        zip_files = glob.glob("vrm-talk4-scenario-*.zip")
        if not zip_files:
            zip_files = glob.glob("*.zip")
        
        if not zip_files:
            print("❌ ZIPファイルが見つかりません")
            sys.exit(1)
        
        # 最新のZIPファイルを選択
        zip_file = max(zip_files, key=os.path.getmtime)
        print(f"🔍 自動検出したZIPファイル: {zip_file}")
    
    if not os.path.exists(zip_file):
        print(f"❌ ZIPファイルが見つかりません: {zip_file}")
        sys.exit(1)
    
    # 出力ファイル名を決定
    output_file = args.output
    if not output_file:
        output_file = generate_output_filename(zip_file)
    
    print("🚀 VRM Talk 5 - 自動音声付き動画合成開始")
    print("=" * 50)
    print(f"📦 入力ZIP: {zip_file}")
    print(f"💾 出力先: {output_file}")
    if args.bgm:
        print(f"🎶 BGM: {args.bgm} (音量: {args.bgm_volume})")
    print()
    
    # ZIPファイル展開
    extracted_dir = extract_zip_file(zip_file)
    if not extracted_dir:
        sys.exit(1)
    
    try:
        # プロジェクトファイルを検索
        video_file, timing_file, audio_dir, sound_dir = find_project_files(extracted_dir)
        
        # ファイル存在確認
        if not video_file or not video_file.exists():
            print("❌ 動画ファイルが見つかりません")
            return False
        
        if not timing_file or not timing_file.exists():
            print("❌ タイミングファイルが見つかりません")
            return False
        
        if not audio_dir or not audio_dir.exists():
            print("❌ 音声ディレクトリが見つかりません")
            return False
        
        print(f"✅ 動画ファイル発見: {video_file}")
        print(f"✅ タイミングファイル発見: {timing_file}")
        print(f"✅ 音声ディレクトリ発見: {len(list(audio_dir.glob('*.wav')))} 個の音声ファイル")
        if sound_dir:
            print(f"✅ SEディレクトリ発見: {len(list(sound_dir.glob('*.wav')))} 個のSEファイル")
        else:
            print("⚠️ SEディレクトリ未発見（音声のみで合成します）")
        print()
        
        # タイミングデータ読み込み
        print("📖 タイミングデータ読み込み...")
        timing_data = load_timing_data(timing_file)
        audio_timings = timing_data.get('audioTimings', [])
        print(f"📊 シーン数: {len(audio_timings)}")
        print(f"📱 タイトル: {timing_data.get('timestamp', 'Unknown')}")
        print()
        
        # 一時作業ディレクトリ作成
        temp_work_dir = Path(tempfile.mkdtemp(prefix="vrm_audio_work_"))
        
        try:
            # 音声タイムラインを作成
            merged_audio = merge_audio_timeline(timing_data, audio_dir, sound_dir, temp_work_dir, args.bgm, args.bgm_volume)
            if not merged_audio:
                print("❌ 音声合成に失敗しました")
                return False
            
            # 動画と音声を合成
            success = merge_video_audio(video_file, merged_audio, output_file, temp_work_dir)
            if success:
                print(f"\n✅ 合成完了!")
                print(f"📁 出力ファイル: {output_file}")
                
                # ファイルサイズを表示
                if os.path.exists(output_file):
                    file_size = os.path.getsize(output_file) / (1024 * 1024)
                    print(f"📏 ファイルサイズ: {file_size:.1f} MB")
                
                return True
            else:
                print("\n❌ 合成失敗")
                return False
        
        finally:
            # 一時作業ディレクトリを削除
            if temp_work_dir.exists():
                shutil.rmtree(temp_work_dir)
                print(f"🧹 音声処理用一時ディレクトリ削除: {temp_work_dir}")
    
    finally:
        # ZIP展開ディレクトリを削除
        if extracted_dir.exists():
            shutil.rmtree(extracted_dir)
            print(f"🧹 ZIP展開ディレクトリ削除: {extracted_dir}")


if __name__ == '__main__':
    try:
        success = main()
        if not success:
            sys.exit(1)
    except KeyboardInterrupt:
        print("\n⚠️ 処理が中断されました")
        sys.exit(1)
    except Exception as e:
        print(f"\n❌ エラーが発生しました: {e}")
        sys.exit(1)