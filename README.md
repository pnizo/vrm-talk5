# VRM Talk 5 - Dual Character Conversation System

2体のVRMモデルが掛け合いで会話する動画を生成するWebシステムです。three-vrmライブラリをベースにしており、VRMモデルとVRMAモーションファイルを使用して対話アニメーションを作成できます。

## 機能

- 2体のVRMキャラクターの同時表示
- JSONシナリオファイルによる会話の制御
- VRMAモーションファイルの再生
- 動的カメラワーク（話者に応じた視点切り替え）
- 背景画像の設定
- リアルタイムアニメーション速度調整

## セットアップ

### 必要な環境

- Node.js (v16以降推奨)
- モダンなWebブラウザ（WebGL対応）

### インストール

```bash
# 依存関係をインストール
npm install

# 開発サーバーを起動
npm run dev
```

ブラウザで `http://localhost:3000` にアクセスしてください。

## 使用方法

### 1. ファイルの準備

以下のファイルを用意してください：

- **Scenario JSON**: 会話シナリオファイル（`scenario_format.json` や `test_scenario.json` を参考）
- **VRM Models**: 2体のVRMキャラクターファイル（`.vrm`）
- **Background Image** (オプション): 背景画像（`.jpg`, `.png`）

### 2. ファイルの読み込み

1. Webページ左上のコントロールパネルから各ファイルを選択
2. "Load Scene" ボタンでシーンを構築
3. "Play Scenario" ボタンで会話を開始

### 3. シナリオファイルの形式

```json
{
  "title": "対話タイトル",
  "settings": {
    "camera": {
      "initial_position": [0, 1.5, 3.5],
      "initial_target": [0, 1.2, 0],
      "fov": 45
    }
  },
  "characters": {
    "character_a": {
      "name": "キャラクター名",
      "position": [-0.8, 0, 0],
      "rotation_y": 15
    },
    "character_b": {
      "name": "キャラクター名",
      "position": [0.8, 0, 0], 
      "rotation_y": -15
    }
  },
  "scenes": [
    {
      "speaker": "character_a",
      "text": "セリフテキスト",
      "animation": "./path/to/animation.vrma",
      "camera_focus": "character_a",
      "pause_after": 2.0
    }
  ],
  "camera_sequences": {
    "character_a": {
      "position": [-0.2, 1.5, 2.5],
      "target": [-0.8, 1.2, 0]
    },
    "character_b": {
      "position": [0.2, 1.5, 2.5],
      "target": [0.8, 1.2, 0]
    },
    "both": {
      "position": [0, 1.5, 3.5],
      "target": [0, 1.2, 0]
    }
  }
}
```

## ファイル構成

```
vrm-talk5/
├── src/
│   ├── main.js          # メインアプリケーション
│   └── vrma-loader.js   # VRMAアニメーション処理
├── index.html           # HTMLページ
├── package.json         # Node.js設定
├── vite.config.js       # Vite設定
├── scenario_format.json # シナリオ形式例
├── test_scenario.json   # テストシナリオ
└── README.md           # このファイル
```

## 技術スタック

- **Three.js**: 3Dレンダリングエンジン
- **@pixiv/three-vrm**: VRMモデル読み込み
- **Vite**: 開発・ビルドツール

## カスタマイズ

### 新しいキャラクター追加

1. VRMファイルを用意
2. シナリオJSONの `characters` セクションに設定を追加
3. 対応する `camera_sequences` を設定

### アニメーションの追加

VRMAファイルをシーンの `animation` プロパティで指定：

```json
{
  "speaker": "character_a",
  "text": "こんにちは！",
  "animation": "./assets/vrma/greeting.vrma",
  "pause_after": 1.5
}
```

## トラブルシューティング

### VRMファイルが読み込めない

- ファイルが破損していないか確認
- VRM 1.0形式に対応しているか確認
- ブラウザのデベロッパーツールでエラーメッセージを確認

### アニメーションが再生されない

- VRMAファイルのパスが正しいか確認
- ファイル形式がGLTF/GLBベースのVRMAか確認

### パフォーマンスの問題

- VRMモデルのポリゴン数を確認
- テクスチャサイズを最適化
- ブラウザのハードウェアアクセラレーションが有効か確認

## ライセンス

このプロジェクトはMITライセンスの下で公開されています。
