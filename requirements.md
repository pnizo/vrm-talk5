# VRM Talk 5 - 技術仕様書

## プロジェクト概要

VRM Talk 5は、2体のVRMキャラクターによる高度な3D会話システムです。vrm-talk4の機能を大幅に拡張し、複数話者同時発話、3Dメディア表示、動的カメラワーク、録画機能を追加しています。

## 要求事項

### 基本機能
- 2体の3Dモデルキャラクターによる対話システム
- VOICEVOX連携による音声合成とリップシンク
- CSV/JSON対応のシナリオシステム
- VRMAアニメーション再生システム
- 3D空間での背景・メディア表示

### 拡張機能
- **talk_nowait**: 複数話者同時発話機能
- **3Dメディア表示**: 画像・動画・テキストの3D空間配置
- **動的カメラワーク**: 話者フォーカス、ズーム制御
- **録画機能**: ブラウザ内動画録画とダウンロード
- **フォント管理**: カスタムフォントによるテロップ表示

## アーキテクチャ設計

### モジュラー設計
システムは明確に分離された11のJavaScriptモジュールで構成：

#### コアシステム
- **main.js**: 全システム統括・初期化制御
- **scene-executor.js**: シナリオ実行エンジン
- **animation-manager.js**: アニメーション統括管理

#### VRM・アニメーション系
- **vrm-loader.js**: VRMモデル読み込み・初期化
- **vrm-animation-player.js**: VRMAアニメーション再生
- **facial-animation.js**: 表情制御システム

#### 音声・表示系
- **voice-manager.js**: 音声合成統括管理
- **voicevox-synthesizer.js**: VOICEVOX API連携
- **lip-sync.js**: リップシンク制御
- **telop-system.js**: 3Dテロップ表示

#### メディア・UI系
- **media-display-system.js**: 3Dメディア表示
- **camera-controller.js**: カメラ制御システム
- **ui-manager.js**: UI制御・イベント管理
- **recording-manager.js**: 録画機能

#### ユーティリティ系
- **asset-loader.js**: リソース読み込み管理
- **csv-parser.js**: CSVパーサー
- **font-loader.js**: フォント読み込み管理


## 技術スタック

### フロントエンド
- **Three.js**: 3Dレンダリングエンジン
- **@pixiv/three-vrm**: VRMモデル制御ライブラリ
- **@pixiv/three-vrm-animation**: VRMAアニメーション制御
- **Vite**: モダンビルドツール

### 音声合成
- **VOICEVOX**: 高品質日本語音声合成エンジン
- **Web Audio API**: リップシンク・音声制御

### データ処理
- **IndexedDB**: 音声キャッシュ永続化
- **MediaRecorder API**: ブラウザ内録画機能
- **Canvas 2D API**: テロップ・メディア描画

### ファイルフォーマット
- **VRM 0.x/1.0**: 3Dキャラクターモデル
- **VRMA/GLTF**: モーション・アニメーション
- **CSV/JSON**: シナリオデータ
- **PNG/JPG/MP4**: メディアリソース

## システム要件

### 実行環境
- モダンブラウザ (Chrome 88+, Firefox 85+, Safari 14+)
- WebGL 2.0対応
- Web Audio API対応
- MediaRecorder API対応 (録画機能)

### 開発環境
- Node.js 16+ (LTS推奨)
- npm/yarn
- VOICEVOX (ローカル音声合成)

### パフォーマンス要件
- VRMモデル: 10,000ポリゴン以下推奨
- テクスチャ: 2048x2048以下推奨
- 音声キャッシュ: IndexedDB 50MB上限対応

