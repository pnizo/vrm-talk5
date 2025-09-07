# VRM Talk 5 - Advanced VRM Character Conversation System

2体のVRMモデルによる高機能な会話システムです。VOICEVOX連携による音声合成、複数話者同時発話、3Dメディア表示、録画機能など、豊富な機能を備えています。

## 主要機能

- **2体のVRMキャラクター同時表示** - フル3Dでリアルな対話
- **CSV/JSON対応シナリオシステム** - 直感的で柔軟な会話制御
- **VOICEVOX音声合成** - 自動リップシンクと豊富な音声バリエーション
- **複数話者同時発話** - `talk_nowait`コマンドで自然な掛け合い
- **3Dメディア表示** - 画像・動画・テキストの3D空間配置
- **動的カメラワーク** - 話者フォーカス、ズーム等の自動制御
- **複数テロップ同時表示** - 話者別テロップの重複表示対応
- **録画機能** - ブラウザ内で動画・音声の録画とダウンロード
- **VRMAアニメーション** - 豊富な表情・動作表現
- **カスタムフォント** - テロップとメディア用の多彩なフォント設定

## セットアップ

### 必要な環境

- **Node.js** (v16以降推奨)
- **モダンなWebブラウザ** (WebGL 2.0対応)
- **VOICEVOX** (音声合成用、ローカルで起動)

### インストール

```bash
# リポジトリをクローン
git clone <repository-url>
cd vrm-talk5

# 依存関係をインストール
npm install

# 開発サーバーを起動
npm run dev
```

ブラウザで `http://localhost:3000` にアクセスしてください。

### VOICEVOX設定

1. [VOICEVOX](https://voicevox.hiroshiba.jp/)をダウンロード・インストール
2. VOICEVOX起動後、設定でCORS許可を有効にする
3. デフォルトでlocalhost:50021で音声合成APIが利用可能になります

## 使用方法

### 1. 基本設定

#### initial_setting.json
システム全体の設定ファイルです。キャラクター、フォント、カメラ等の基本設定を定義します。

詳細は **[MANUAL_INITIAL_SETTING.md](MANUAL_INITIAL_SETTING.md)** を参照してください。

#### assets フォルダ
以下のファイルを配置してください：

```
assets/
├── [character].vrm      # VRMキャラクターファイル
├── [animation].vrma     # VRMAアニメーションファイル  
├── [background].png     # 背景画像
├── [media].jpg/.png     # メディア表示用画像
└── [video].mp4          # メディア表示用動画
```

### 2. シナリオ作成

#### CSVシナリオ（推奨）
直感的で編集しやすいCSV形式でシナリオを記述できます。

```csv
command,target,scale,offset_x,offset_y,font_type,text,pause_after,animation,expression
talk,character_a,,,,,こんにちは！,2.0,001_motion_pose,happy
talk_nowait,character_a,,,,,同時に話します,1.0,,neutral  
talk_nowait,character_b,,,,,私も話します,1.5,,happy
camera,focus_a,,,,,,2.0,,
media_add,text_0,,,,back_144_w,黒板の文字,,,
```

詳細は **[MANUAL_CSV_SCENARIO.md](MANUAL_CSV_SCENARIO.md)** を参照してください。

### 3. 実行手順

1. **設定読み込み**: "Load Initial Settings" で `initial_setting.json` を読み込み
2. **シナリオ読み込み**: "Load Scenario" でCSV/JSONシナリオを読み込み  
3. **音声キャッシュ**: "Build Voice Cache" で音声を事前生成（推奨）
4. **再生**: "Play Scenario" でシナリオ実行
5. **録画**: 必要に応じて "Start Recording" で動画録画

### 4. 新機能

#### talk_nowait（同時発話）
```csv
talk_nowait,character_a,,,,,最初の発話,1.0,,neutral
talk_nowait,character_b,,,,,同時発話,1.5,,happy
talk,character_a,,,,,通常発話で締め,,,neutral
```

#### 3Dメディア表示
```csv
media_add,image,0.8,2.0,-1.0,,background.jpg,,,
media_add,text_0,,,,back_144_w,大きな文字,,,
media_add,movie,1.2,,,, sample.mp4,,,
```

## ファイル構成

```
vrm-talk5/
├── src/
│   ├── main.js                     # メインアプリケーション（リファクタリング済み）
│   ├── animation-manager.js        # アニメーション管理システム
│   ├── asset-loader.js            # アセット読み込み管理
│   ├── camera-controller.js       # カメラ制御システム
│   ├── csv-parser.js              # CSVパーサー
│   ├── facial-animation.js        # 表情アニメーション
│   ├── font-loader.js             # フォント読み込み管理
│   ├── lip-sync.js                # リップシンク制御
│   ├── media-display-system.js    # 3Dメディア表示（リファクタリング済み）
│   ├── recording-manager.js       # 録画管理システム（リファクタリング済み）
│   ├── scene-executor.js          # シーン実行エンジン（リファクタリング済み）
│   ├── telop-system.js            # テロップ表示システム（リファクタリング済み）
│   ├── ui-manager.js              # UI管理システム（リファクタリング済み）
│   ├── voice-manager.js           # 音声管理システム（リファクタリング済み）
│   ├── voicevox-synthesizer.js    # VOICEVOX音声合成（リファクタリング済み）
│   ├── vrm-animation-player.js    # VRMアニメーション再生（リファクタリング済み）
│   └── vrm-loader.js              # VRMローダー（リファクタリング済み）
├── assets/                        # リソースファイル
├── scenario/                      # シナリオファイル
├── initial_setting.json           # システム設定
├── MANUAL_INITIAL_SETTING.md      # 設定マニュアル
├── MANUAL_CSV_SCENARIO.md         # シナリオマニュアル
├── dictionary_readme.md           # 辞書機能マニュアル
├── requirements.md                # 技術仕様書
├── index.html                     # HTMLページ
├── package.json                   # Node.js設定
├── vite.config.js                # Vite設定
└── README.md                     # このファイル
```

## 技術スタック

- **Three.js**: 3Dレンダリングエンジン
- **@pixiv/three-vrm**: VRMモデル読み込み・制御
- **@pixiv/three-vrm-animation**: VRMAアニメーション
- **VOICEVOX**: 音声合成エンジン
- **Vite**: 開発・ビルドツール

## コード品質改善

### 最新のリファクタリング成果

全てのJavaScriptモジュールに対して包括的なコードリファクタリングを実施しました：

#### 実施内容
- **未使用関数の削除**: 全モジュールで不要なコードを除去
- **重複ロジックの統合**: DRY原則に基づく重複コード削除
- **ヘルパーメソッド化**: 共通処理を再利用可能な形式に分離

#### 主要改善ポイント
- **main.js**: 9個のヘルパーメソッドでボタン管理・キャラクター設定・UI処理を統合
- **recording-manager.js**: 録画制御の共通処理を8個のヘルパーメソッドに分離
- **scene-executor.js**: executeMediaAdd()を76行から3行に圧縮
- **telop-system.js**: フォント・テクスチャ処理を15個のヘルパーメソッドで統合
- **voice-manager.js**: キャラクター判定・音声処理の統合化
- **vrm-animation-player.js**: 呼吸アニメーション・T-pose管理の最適化
- **vrm-loader.js**: SpringBone設定・VRM初期化処理の統合

#### 技術的メリット
- **保守性向上**: 重複コード除去により保守コストを削減
- **可読性改善**: 機能別のヘルパーメソッドで処理が明確化
- **拡張性強化**: 再利用可能なコンポーネント設計
- **バグ削減**: 統合されたロジックによる動作の一貫性確保

すべての外部インターフェースは保持されており、既存機能への影響はありません。

## カスタマイズ

### 新しいキャラクター追加

1. **VRMファイル**: `assets/` フォルダに配置
2. **initial_setting.json**: `characters` セクションに設定追加
3. **カメラアングル**: `camera_sequences` に対応するアングル設定

```json
"character_c": {
  "name": "新キャラクター",
  "vrm_path": "newcharacter",
  "position": [0, 0, 0],
  "rotation": [0, 0, 0],
  "voice": {"speaker_id": 1, "speed": 1.0},
  "font_type": "a"
}
```

### フォントタイプ追加

```json
"custom_font": {
  "family": "Arial",
  "size": 48,
  "style": "bold", 
  "color": "#FF6B6B",
  "border_color": "#000000",
  "border_width": 4
}
```

### カスタムアニメーション

VRMAファイルをassetsに配置し、CSVで指定：

```csv
talk,character_a,,,,,こんにちは！,2.0,custom_animation,happy
```

## トラブルシューティング

### 音声合成が動作しない

- **VOICEVOX起動確認**: localhost:50021にアクセスしてAPIが応答するか確認
- **CORS設定**: VOICEVOX設定でCORS許可が有効になっているか確認
- **ブラウザコンソール**: エラーメッセージを確認

### ファイル読み込みエラー

- **VRMファイル**: VRM 1.0形式、破損なし、適切なファイル名
- **VRMAファイル**: GLTF/GLBベース、assetsフォルダに配置
- **メディアファイル**: 対応形式（jpg, png, mp4）、適切なファイルサイズ

### パフォーマンス問題

- **VRMモデル**: ポリゴン数・テクスチャサイズの最適化
- **ブラウザ設定**: ハードウェアアクセラレーション有効化
- **音声キャッシュ**: 事前にBuild Voice Cacheを実行

### 同時発話が機能しない

- **talk_nowait使用**: `talk`ではなく`talk_nowait`コマンドを使用
- **pause_after設定**: 適切な時間間隔を設定
- **テロップ重複**: 意図的な動作です

### 録画が失敗する

- **ブラウザ対応**: Chrome/Edge推奨（MediaRecorder API対応）
- **メモリ不足**: 長時間録画の場合はブラウザを再起動

## ライセンス

このプロジェクトはMITライセンスの下で公開されています。

## クレジット

- **音声合成エンジン**: VOICEVOX (https://voicevox.hiroshiba.jp/)

- **サンプルVRM**: Vroid Studio (https://vroid.com/studio)

- **サンプルVRMA**: 
  - pixiv 様 (Animation credits to pixiv Inc. 's VRoid Project)
  - 織部呉服 様 (https://booth.pm/ja/items/5876268)
  - スパッツ 様 (https://booth.pm/ja/items/5917598)

- **サンプル背景画像**:
  - 青空教室 様 (https://commons.nicovideo.jp/works/nc301161)

- **サンプル音声**:
  - VOICEVOX:冥鳴ひまり
  - VOICEVOX:満別花丸
