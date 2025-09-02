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
    
    return video_file, timing_file, audio_dir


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


def merge_audio_timeline(timing_data, audio_dir, temp_dir):
    """音声ファイルをタイムラインに合成"""
    print("🎵 音声タイムライン作成...")
    
    # 最大時間を計算
    max_time = 0
    audio_timings = timing_data.get('audioTimings', [])
    
    for audio_timing in audio_timings:
        start_time = audio_timing.get('startTime', 0)
        duration = audio_timing.get('duration', 2.0)
        
        # startTime + duration + 1秒の余裕
        end_time = start_time + duration + 1.0
        max_time = max(max_time, end_time)
    
    # 余裕を持って3秒追加
    total_duration = max_time + 3.0
    print(f"📺 推定動画長: {total_duration:.2f}秒")
    
    # 無音ベースファイルを作成
    silent_audio = temp_dir / "silent_base.wav"
    if not create_silent_audio(total_duration, silent_audio):
        print("❌ 無音音声作成失敗")
        return None
    
    # FFmpegコマンドを構築
    cmd = ['ffmpeg', '-y']
    
    # ベース無音音声を追加
    cmd.extend(['-i', str(silent_audio)])
    
    # 各音声ファイルを追加
    audio_inputs = []
    filter_parts = []
    
    audio_timings = timing_data.get('audioTimings', [])
    
    for i, audio_timing in enumerate(audio_timings):
        audio_filename = audio_timing.get('audioFile', f"scene_{i}.wav")
        audio_path = audio_dir / audio_filename
        
        if not audio_path.exists():
            print(f"⚠️ 音声ファイル未発見: {audio_filename}")
            continue
        
        start_time = audio_timing.get('startTime', 0)
        print(f"🎤 シーン{i+1}: {start_time:.2f}秒 - {audio_filename}")
        
        cmd.extend(['-i', str(audio_path)])
        audio_inputs.append(i + 1)  # 入力インデックス（0は無音）
        
        # 遅延フィルターを追加
        delay_ms = int(start_time * 1000)
        filter_parts.append(f"[{i+1}]adelay={delay_ms}|{delay_ms}[delayed{i}]")
    
    if not audio_inputs:
        print("⚠️ 有効な音声ファイルがありません")
        return str(silent_audio)
    
    # 音声をミックス
    mix_inputs = "[0]"  # 無音ベース
    for i in range(len(audio_inputs)):
        mix_inputs += f"[delayed{i}]"
    
    filter_parts.append(f"{mix_inputs}amix=inputs={len(audio_inputs)+1}:duration=longest")
    
    # フィルターを追加
    cmd.extend(['-filter_complex', ';'.join(filter_parts)])
    cmd.extend(['-ac', '1'])  # モノラル
    
    # 出力ファイル
    final_audio = temp_dir / "merged_audio.wav"
    cmd.append(str(final_audio))
    
    print("🔧 音声合成実行中...")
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


def merge_video_audio(video_file, audio_file, output_file):
    """動画と音声を合成"""
    print("🎬 動画と音声の合成...")
    
    cmd = [
        'ffmpeg', '-y',
        '-i', str(video_file),
        '-i', str(audio_file),
        '-c:v', 'libx264',
        '-c:a', 'aac',
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-shortest',
        str(output_file)
    ]
    
    print(cmd)
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✅ 動画合成完了: {output_file}")
            return True
        else:
            print(f"❌ 動画合成失敗: {result.stderr}")
            return False
    except Exception as e:
        print(f"❌ 動画合成エラー: {e}")
        return False


def generate_output_filename(zip_file_path):
    """ZIPファイル名から出力ファイル名を生成"""
    zip_path = Path(zip_file_path)
    zip_name = zip_path.stem
    
    # 出力ファイル名を生成
    output_name = f"{zip_name}_merged.mp4"
    output_path = zip_path.parent / output_name
    
    return str(output_path)


def main():
    parser = argparse.ArgumentParser(
        description='VRM Talk 4 シナリオ動画音声合成ツール',
        formatter_class=argparse.RawDescriptionHelpFormatter
    )
    
    parser.add_argument('zip_file', nargs='?', help='シナリオZIPファイル')
    parser.add_argument('-o', '--output', help='出力動画ファイル')
    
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
    
    print("🚀 VRM Talk 4 - 自動音声付き動画合成開始")
    print("=" * 50)
    print(f"📦 入力ZIP: {zip_file}")
    print(f"💾 出力先: {output_file}")
    print()
    
    # ZIPファイル展開
    extracted_dir = extract_zip_file(zip_file)
    if not extracted_dir:
        sys.exit(1)
    
    try:
        # プロジェクトファイルを検索
        video_file, timing_file, audio_dir = find_project_files(extracted_dir)
        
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
            merged_audio = merge_audio_timeline(timing_data, audio_dir, temp_work_dir)
            if not merged_audio:
                print("❌ 音声合成に失敗しました")
                return False
            
            # 動画と音声を合成
            success = merge_video_audio(video_file, merged_audio, output_file)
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