# VOICEVOX辞書管理スクリプト

VOICEVOXエンジンのユーザー辞書を管理するためのPythonスクリプトです。専門用語や固有名詞の読み方を登録・管理できます。

## 必要な環境

- Python 3.6以上
- requestsライブラリ
- 起動中のVOICEVOXエンジン

## インストール

```bash
pip install requests
```

## 使用方法

### 基本コマンド

```bash
# ヘルプ表示
python voicevox_dictionary_manager.py --help

# 単語を追加
python voicevox_dictionary_manager.py add "VRM" "ブイアールエム" 0

# 品詞と優先度を指定して追加
python voicevox_dictionary_manager.py add "GitHub" "ギットハブ" 0 --word-type "名詞" --priority 5

# 辞書の全単語を表示
python voicevox_dictionary_manager.py list

# CSVファイルから一括インポート
python voicevox_dictionary_manager.py import dictionary_sample.csv

# 辞書をCSVファイルにエクスポート
python voicevox_dictionary_manager.py export my_dictionary.csv

# 単語を更新（UUIDが必要）
python voicevox_dictionary_manager.py update "abc123-def456" "VRM" "ヴイアールエム" 0

# 単語を削除
python voicevox_dictionary_manager.py delete "abc123-def456"
```

### VOICEVOXエンジンの接続設定

```bash
# 異なるホスト・ポートを指定
python voicevox_dictionary_manager.py --host 192.168.1.100 --port 50021 list
```

## CSVファイル形式

### インポート用CSV形式

```csv
surface,pronunciation,accent_type,word_type,priority
VRM,ブイアールエム,0,,5
VOICEVOX,ボイスボックス,0,,5
GitHub,ギットハブ,0,,3
API,エーピーアイ,1,,3
```

#### 各列の説明

- **surface**: 単語の表記（必須）
- **pronunciation**: カタカナ読み（必須）
- **accent_type**: アクセント型番号（必須、0以上の整数）
- **word_type**: 品詞（任意）
- **priority**: 優先度（任意、数値が高いほど優先）

### アクセント型について

アクセント型は日本語のピッチパターンを表します：

- **0**: 平板型（全体が平坦）
- **1**: 頭高型（最初が高く、その後低い）  
- **2**: 中高型（途中が高い）
- **3以上**: 後ろほど低くなるパターン

## 使用例

### 1. VRM Talk関連用語を登録

```bash
# 基本的な用語登録
python voicevox_dictionary_manager.py add "VRM" "ブイアールエム" 0 --priority 5
python voicevox_dictionary_manager.py add "VOICEVOX" "ボイスボックス" 0 --priority 5
python voicevox_dictionary_manager.py add "Three.js" "スリージェイエス" 3 --priority 3
```

### 2. CSVファイルから一括登録

```bash
# サンプル辞書をインポート
python voicevox_dictionary_manager.py import dictionary_sample.csv
```

### 3. 辞書の確認とバックアップ

```bash
# 現在の辞書内容を確認
python voicevox_dictionary_manager.py list

# 辞書をバックアップ
python voicevox_dictionary_manager.py export backup_$(date +%Y%m%d).csv
```

## トラブルシューティング

### VOICEVOXエンジンに接続できない

1. VOICEVOXエンジンが起動しているか確認
2. ポート番号が正しいか確認（デフォルト: 50021）
3. ファイアウォールの設定を確認

### 読み方が反映されない

1. 読み方はカタカナで入力してください
2. アクセント型を適切に設定してください
3. 優先度を高く設定してください（推奨: 5以上）

### CSVインポートでエラーが発生する

1. ファイルがUTF-8エンコーディングになっているか確認
2. 必須列（surface, pronunciation, accent_type）があるか確認
3. accent_typeが数値になっているか確認

## 注意事項

- 辞書への変更は即座にVOICEVOXエンジンに反映されます
- UUIDは辞書に追加時に自動生成されます
- 同じ表記の単語を複数登録すると、優先度の高いものが使用されます
- VOICEVOXエンジンを再起動しても辞書の内容は保持されます

## ライセンス

このスクリプトはMITライセンスの下で提供されます。