# initial_setting.json マニュアル

VRM Talk 5のメイン設定ファイルです。システム全体の基本設定、キャラクター設定、フォント設定、カメラ設定等を定義します。

## 全体構造

```json
{
  "settings": { ... },
  "characters": { ... },
  "font_types": { ... },
  "camera_sequences": { ... },
  "animation_settings": { ... }
}
```

## settings（システム設定）

### video
映像の基本設定

```json
"video": {
  "width": 1280,    // 映像幅（ピクセル）
  "height": 720,    // 映像高さ（ピクセル）  
  "fps": 30         // フレームレート
}
```

### background
背景設定

```json
"background": {
  "type": "image",     // 背景タイプ（"image", "color"）
  "path": "pool.png"   // 背景画像ファイル名（assetsフォルダ内）
}
```

### camera
初期カメラ設定

```json
"camera": {
  "initial_position": [0, 1.5, 3.5], // 初期位置 [x, y, z]
  "initial_target": [0, 1.2, 0],     // 初期注視点 [x, y, z]
  "fov": 45                          // 視野角（度）
}
```

## characters（キャラクター設定）

各キャラクターの設定を定義します。

```json
"character_a": {
  "name": "お姉さん",              // 表示名
  "vrm_path": "downer-girl",      // VRMファイル名（拡張子不要）
  "vrma_path": "腰あて立ち",       // 初期VRMAアニメーション名
  "position": [-1.8, 0, 0],       // 配置位置 [x, y, z]
  "rotation": [0, 50, 0],         // 回転 [x, y, z] 度数
  "voice": {
    "speaker_id": 14,             // VOICEVOX話者ID
    "voice_type": "normal",       // 音声タイプ
    "speed": 1.3                  // 話速
  },
  "font_type": "a"                // デフォルトフォントタイプ
}
```

## font_types（フォント設定）

テロップやメディア表示で使用するフォント設定

```json
"a": {
  "family": "Shippori Antique",   // フォントファミリー
  "size": 32,                     // フォントサイズ（px）
  "style": "normal",              // フォントスタイル（"normal", "italic", "bold"）
  "color": "#FFEFEF",             // 文字色
  "border_color": "#7F2F2F",      // 縁取り色
  "border_width": 6,              // 縁取り幅（px）
  "align": "center",              // テキスト整列 ("left", "center", "right")
  "line_height": 1.5,             // 行間倍率（オプション、1.5 = 150%）
  "line_spacing": 10              // 行間ピクセル値（オプション、line_heightと併用不可）
}
```

#### テキスト整列（align）
- `"left"`: 左寄せ
- `"center"`: 中央揃え（デフォルト）
- `"right"`: 右寄せ

#### 行間設定
以下のどちらか一方を指定：

- `line_height`: 倍率指定（例：1.5 = フォントサイズの1.5倍の行の高さ）
- `line_spacing`: ピクセル指定（例：10 = 10ピクセルの行間）

未指定の場合、テロップは20%、メディア表示は30%の行間が適用されます。

### 特殊フォントタイプ

- `back_72_y`: 黒板用72pxフォント（黄色）
- `back_144_w`: 黒板用144pxフォント（白色）

## camera_sequences（カメラシーケンス）

シナリオで使用するカメラアングル設定

```json
"focus_a": {
  "position": [-1.5, 1.25, 1.5],  // カメラ位置 [x, y, z]
  "target": [-1.8, 1.2, 0]        // 注視点 [x, y, z]
},
"focus_default": {
  "position": [0, 1.5, 3.5],      // デフォルトアングル
  "target": [0, 1.2, 0]
},
"focus_zoom": {
  "position": [0, 1.5, 3.0],      // ズームイン
  "target": [0, 1.2, 0]
}
```

### 標準カメラアングル

- `focus_a`: キャラクターA中心
- `focus_b`: キャラクターB中心  
- `focus_default`: 全体表示
- `focus_zoom`: ズームイン

## animation_settings（アニメーション設定）

### mouth_shapes（口の形設定）

リップシンク用の口の形定義

```json
"mouth_shapes": {
  "a": {"Fcl_MTH_A": 1.0, "duration": 0.2},    // あ行
  "i": {"Fcl_MTH_I": 1.0, "duration": 0.2},    // い行
  "u": {"Fcl_MTH_U": 1.0, "duration": 0.2},    // う行
  "e": {"Fcl_MTH_E": 1.0, "duration": 0.2},    // え行
  "o": {"Fcl_MTH_O": 1.0, "duration": 0.2},    // お行
  "pau": {"Fcl_MTH_Neutral": 0.2, "duration": 0.1}  // 無音
}
```

### その他アニメーション設定

```json
"transition_speed": 0.2,                    // 遷移速度
"default_mouth_shape": "Fcl_MTH_Neutral"   // デフォルト口の形
```

## ファイル配置

```
assets/
├── downer-girl.vrm          # VRMファイル
├── boyish.vrm
├── 腰あて立ち.vrma          # VRMAファイル
├── ゆるくピース.vrma
├── pool.png                 # 背景画像
└── ...
```

## 注意事項

- JSON形式なので、コメントは記述できません
- すべての文字列は二重引用符で囲む必要があります
- 最後の要素にはカンマを付けないでください
- 数値は引用符で囲まないでください
- 配列は `[...]`、オブジェクトは `{...}` で囲みます