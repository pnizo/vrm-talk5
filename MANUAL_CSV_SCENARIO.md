# シナリオCSV マニュアル

VRM Talk 5で実行するシナリオをCSV形式で記述する方法を説明します。

## CSVフォーマット

```csv
command,target,scale,offset_x,offset_y,font_type,text,pause_after,animation,expression
```

### カラム説明

| カラム | 説明 | 例 |
|--------|------|-----|
| command | 実行するコマンド | `talk`, `talk_nowait`, `camera`, `media_add`, `nop` |
| target | 対象（話者、カメラ、メディア） | `character_a`, `focus_a`, `text_0` |
| scale | スケール（メディア用） | `1.0`, `0.5` |
| offset_x | X軸オフセット（メディア用） | `2.0`, `-1.5` |
| offset_y | Y軸オフセット（メディア用） | `1.2`, `-0.8` |
| font_type | フォントタイプ | `a`, `b`, `back_72_y` |
| text | 発話内容・メディア内容 | `こんにちは`, `image.png` |
| pause_after | 後続待機時間（秒） | `2.0`, `0.5` |
| animation | アニメーション名 | `001_motion_pose`, `VRMA_01` |
| expression | 表情 | `happy`, `neutral`, `surprised` |

## コマンド詳細

### talk（通常発話）

キャラクターが発話し、音声・アニメーション・テロップが完了してから次へ進みます。

```csv
talk,character_a,,,,,こんにちは！,2.0,001_motion_pose,happy
```

- **target**: `character_a`, `character_b`
- **text**: 発話内容（`\n`で改行）
- **pause_after**: 発話完了後の追加待機時間
- **animation**: VRMAアニメーション名
- **expression**: 表情名

### talk_nowait（非待機発話）

音声・アニメーション開始後、完了を待たずに即座に次へ進みます。複数話者の同時発話が可能です。

```csv
talk_nowait,character_a,,,,,まず私が話します,1.0,,neutral
talk_nowait,character_b,,,,,私も同時に話します,1.5,,happy
```

- **pause_after**: 次のシーンまでの待機時間（0なら即座に進行）
- テロップは自動で隠れず、重複表示されます

### camera（カメラ制御）

カメラアングルを変更します。

```csv
camera,focus_a,,,,,,2.0,,
camera,focus_default,,,,,,1.0,,
```

- **target**: `focus_a`, `focus_b`, `focus_default`, `focus_zoom`
- **pause_after**: カメラ遷移完了後の待機時間

### media_add（メディア追加）

画像・動画・テキストを3D空間に表示します。

#### 画像表示
```csv
media_add,image,0.8,2.0,-1.0,,background.jpg,,,
```

#### 動画表示  
```csv
media_add,movie,1.2,,,, sample.mp4,,,
```

#### テキスト表示
```csv
media_add,text_0,,,,back_72_y,黒板に書く文字,,,
media_add,text_1,,,1.2,back_144_w,大きな文字,,,
```

- **target**: 
  - `image` (1つまで)
  - `movie` (1つまで)  
  - `text_0`, `text_1`, `text_2` (3つまで)
- **scale**: 表示スケール（デフォルト: 1.0）
- **offset_x/y**: 位置オフセット
- **font_type**: テキスト用フォント設定
- **text**: ファイル名またはテキスト内容

### media_del（メディア削除）

指定メディアを削除します。

```csv
media_del,image,,,,,,,,
media_del,text_0,,,,,,,,
```

### media_clear（全メディア削除）

全メディアを一括削除します。

```csv
media_clear,,,,,,,,,
```

### nop（待機）

指定時間待機します。

```csv
nop,,,,,,,2.0,,
```

## 特殊記法

### 改行
テキスト内で `\n` を使用して改行できます。

```csv
talk,character_a,,,,,1行目\n2行目\n3行目,,,neutral
```

### 空の値
不要なカラムは空欄にできます。

```csv
talk,character_a,,,,,こんにちは,,,
```

## サンプルシナリオ

```csv
command,target,scale,offset_x,offset_y,font_type,text,pause_after,animation,expression
media_add,text_0,,,,back_144_w,今日の授業,,,
camera,focus_default,,,,,,1.0,,
talk,character_a,,,,,おはようございます！,,,happy
talk,character_b,,,,,おはようございます！,,,happy
talk_nowait,character_a,,,,,それでは始めましょう,1.0,,neutral
talk_nowait,character_b,,,,,はい！,0.5,,happy
talk,character_a,,,,,素晴らしい反応ですね,2.0,001_motion_pose,happy
media_clear,,,,,,,,,
camera,focus_a,,,,,,1.5,,
talk,character_a,,,,,以上で終了です,,,neutral
```

## ベストプラクティス

### 1. 同時発話の活用
```csv
talk_nowait,character_a,,,,,準備はいいですか？,1.0,,neutral
talk_nowait,character_b,,,,,はい！,1.5,,happy
talk,character_a,,,,,それでは始めましょう,,,happy
```

### 2. カメラワーク
話者に合わせてカメラを切り替えると臨場感が向上します。

```csv
camera,focus_a,,,,,,1.0,,
talk,character_a,,,,,私の話です,,,neutral
camera,focus_b,,,,,,1.0,,  
talk,character_b,,,,,私の返事です,,,happy
```

### 3. メディア活用
```csv
media_add,image,0.8,3.0,1.0,,diagram.png,,,
talk,character_a,,,,,この図をご覧ください,3.0,VRMA_01,neutral
media_del,image,,,,,,,,
```

## 注意事項

- CSVの1行目は必ずヘッダー行にしてください
- 文字コードはUTF-8で保存してください
- カンマが含まれるテキストは引用符で囲んでください: `"こんにちは, 世界"`
- ファイル名にスペースが含まれる場合は引用符で囲んでください
- `talk_nowait`使用時はテロップの重複表示に注意してください