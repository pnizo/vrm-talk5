#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
VOICEVOX辞書管理スクリプト
読み方の修正や専門用語の登録を行います。
"""

import requests
import json
import sys
import argparse
from typing import Dict, List, Optional

class VoicevoxDictionaryManager:
    def __init__(self, host: str = "127.0.0.1", port: int = 50021):
        self.base_url = f"http://{host}:{port}"
        self.session = requests.Session()
    
    def check_connection(self) -> bool:
        """VOICEVOXエンジンとの接続確認"""
        try:
            response = self.session.get(f"{self.base_url}/speakers")
            return response.status_code == 200
        except requests.exceptions.RequestException:
            return False
    
    def get_user_dict_words(self) -> Optional[Dict]:
        """ユーザー辞書の全単語を取得"""
        try:
            response = self.session.get(f"{self.base_url}/user_dict")
            if response.status_code == 200:
                return response.json()
            else:
                print(f"エラー: ユーザー辞書取得失敗 (ステータス: {response.status_code})")
                return None
        except requests.exceptions.RequestException as e:
            print(f"エラー: 接続失敗 - {e}")
            return None
    
    def add_user_dict_word(self, surface: str, pronunciation: str, accent_type: int, 
                          word_type: Optional[str] = None, priority: Optional[int] = None) -> bool:
        """ユーザー辞書に単語を追加"""
        data = {
            "surface": surface,
            "pronunciation": pronunciation,
            "accent_type": accent_type
        }
        
        if word_type:
            data["word_type"] = word_type
        if priority is not None:
            data["priority"] = priority
        
        try:
            response = self.session.post(
                f"{self.base_url}/user_dict_word",
                params=data
            )
            
            if response.status_code == 200:
                word_uuid = response.text.strip('"')
                print(f"✅ 単語追加成功: {surface} -> {pronunciation} (UUID: {word_uuid})")
                return True
            else:
                print(f"❌ 単語追加失敗: {surface} (ステータス: {response.status_code})")
                if response.text:
                    print(f"   詳細: {response.text}")
                return False
                
        except requests.exceptions.RequestException as e:
            print(f"❌ 接続エラー: {e}")
            return False
    
    def update_user_dict_word(self, word_uuid: str, surface: str, pronunciation: str, 
                             accent_type: int, word_type: Optional[str] = None, 
                             priority: Optional[int] = None) -> bool:
        """ユーザー辞書の単語を更新"""
        data = {
            "surface": surface,
            "pronunciation": pronunciation,
            "accent_type": accent_type
        }
        
        if word_type:
            data["word_type"] = word_type
        if priority is not None:
            data["priority"] = priority
        
        try:
            response = self.session.put(
                f"{self.base_url}/user_dict_word/{word_uuid}",
                params=data
            )
            
            if response.status_code == 204:
                print(f"✅ 単語更新成功: {surface} -> {pronunciation}")
                return True
            else:
                print(f"❌ 単語更新失敗: {surface} (ステータス: {response.status_code})")
                return False
                
        except requests.exceptions.RequestException as e:
            print(f"❌ 接続エラー: {e}")
            return False
    
    def delete_user_dict_word(self, word_uuid: str) -> bool:
        """ユーザー辞書から単語を削除"""
        try:
            response = self.session.delete(f"{self.base_url}/user_dict_word/{word_uuid}")
            
            if response.status_code == 204:
                print(f"✅ 単語削除成功: UUID {word_uuid}")
                return True
            else:
                print(f"❌ 単語削除失敗: UUID {word_uuid} (ステータス: {response.status_code})")
                return False
                
        except requests.exceptions.RequestException as e:
            print(f"❌ 接続エラー: {e}")
            return False
    
    def import_from_csv(self, csv_file: str) -> None:
        """CSVファイルから辞書をインポート"""
        import csv
        
        success_count = 0
        error_count = 0
        
        try:
            with open(csv_file, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    surface = row.get('surface', '').strip()
                    pronunciation = row.get('pronunciation', '').strip()
                    accent_type = int(row.get('accent_type', 0))
                    word_type = row.get('word_type', '').strip() or None
                    priority = row.get('priority', '').strip()
                    priority = int(priority) if priority else None
                    
                    if surface and pronunciation:
                        if self.add_user_dict_word(surface, pronunciation, accent_type, word_type, priority):
                            success_count += 1
                        else:
                            error_count += 1
                    else:
                        print(f"⚠️  スキップ: 必須項目が不足 - {row}")
                        error_count += 1
        
        except FileNotFoundError:
            print(f"❌ ファイルが見つかりません: {csv_file}")
            return
        except Exception as e:
            print(f"❌ CSVインポートエラー: {e}")
            return
        
        print(f"\n📊 インポート結果: 成功 {success_count}件, エラー {error_count}件")
    
    def export_to_csv(self, csv_file: str) -> None:
        """ユーザー辞書をCSVファイルにエクスポート"""
        import csv
        
        words = self.get_user_dict_words()
        if not words:
            print("❌ 辞書データの取得に失敗しました")
            return
        
        try:
            with open(csv_file, 'w', newline='', encoding='utf-8') as f:
                fieldnames = ['uuid', 'surface', 'pronunciation', 'accent_type', 'word_type', 'priority']
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                
                writer.writeheader()
                for uuid, word_data in words.items():
                    writer.writerow({
                        'uuid': uuid,
                        'surface': word_data.get('surface', ''),
                        'pronunciation': word_data.get('pronunciation', ''),
                        'accent_type': word_data.get('accent_type', 0),
                        'word_type': word_data.get('word_type', ''),
                        'priority': word_data.get('priority', '')
                    })
            
            print(f"✅ エクスポート完了: {csv_file} ({len(words)}件)")
            
        except Exception as e:
            print(f"❌ エクスポートエラー: {e}")
    
    def list_words(self) -> None:
        """ユーザー辞書の全単語を表示"""
        words = self.get_user_dict_words()
        if not words:
            print("❌ 辞書データの取得に失敗しました")
            return
        
        if not words:
            print("📝 ユーザー辞書は空です")
            return
        
        print(f"📚 ユーザー辞書一覧 ({len(words)}件):")
        print("-" * 80)
        
        for uuid, word_data in words.items():
            surface = word_data.get('surface', '')
            pronunciation = word_data.get('pronunciation', '')
            accent_type = word_data.get('accent_type', 0)
            word_type = word_data.get('word_type', '')
            priority = word_data.get('priority', '')
            
            print(f"UUID: {uuid}")
            print(f"  単語: {surface} -> {pronunciation}")
            print(f"  アクセント: {accent_type}, 品詞: {word_type}, 優先度: {priority}")
            print()

def main():
    parser = argparse.ArgumentParser(description='VOICEVOX辞書管理スクリプト')
    parser.add_argument('--host', default='127.0.0.1', help='VOICEVOXホスト (default: 127.0.0.1)')
    parser.add_argument('--port', type=int, default=50021, help='VOICEVOXポート (default: 50021)')
    
    subparsers = parser.add_subparsers(dest='command', help='利用可能なコマンド')
    
    # add コマンド
    add_parser = subparsers.add_parser('add', help='単語を追加')
    add_parser.add_argument('surface', help='表記（単語）')
    add_parser.add_argument('pronunciation', help='読み方（カタカナ）')
    add_parser.add_argument('accent_type', type=int, help='アクセント型（0-）')
    add_parser.add_argument('--word-type', help='品詞')
    add_parser.add_argument('--priority', type=int, help='優先度')
    
    # update コマンド
    update_parser = subparsers.add_parser('update', help='単語を更新')
    update_parser.add_argument('uuid', help='単語のUUID')
    update_parser.add_argument('surface', help='表記（単語）')
    update_parser.add_argument('pronunciation', help='読み方（カタカナ）')
    update_parser.add_argument('accent_type', type=int, help='アクセント型（0-）')
    update_parser.add_argument('--word-type', help='品詞')
    update_parser.add_argument('--priority', type=int, help='優先度')
    
    # delete コマンド
    delete_parser = subparsers.add_parser('delete', help='単語を削除')
    delete_parser.add_argument('uuid', help='削除する単語のUUID')
    
    # list コマンド
    list_parser = subparsers.add_parser('list', help='全単語を表示')
    
    # import コマンド
    import_parser = subparsers.add_parser('import', help='CSVから辞書をインポート')
    import_parser.add_argument('csv_file', help='インポート元CSVファイル')
    
    # export コマンド
    export_parser = subparsers.add_parser('export', help='辞書をCSVにエクスポート')
    export_parser.add_argument('csv_file', help='エクスポート先CSVファイル')
    
    args = parser.parse_args()
    
    if not args.command:
        parser.print_help()
        return
    
    # VOICEVOX辞書管理インスタンス作成
    manager = VoicevoxDictionaryManager(args.host, args.port)
    
    # 接続確認
    if not manager.check_connection():
        print(f"❌ VOICEVOXエンジンに接続できません: {manager.base_url}")
        print("   VOICEVOXエンジンが起動していることを確認してください。")
        sys.exit(1)
    
    print(f"✅ VOICEVOXエンジンに接続しました: {manager.base_url}")
    
    # コマンド実行
    if args.command == 'add':
        manager.add_user_dict_word(
            args.surface, 
            args.pronunciation, 
            args.accent_type, 
            args.word_type, 
            args.priority
        )
    
    elif args.command == 'update':
        manager.update_user_dict_word(
            args.uuid,
            args.surface,
            args.pronunciation,
            args.accent_type,
            args.word_type,
            args.priority
        )
    
    elif args.command == 'delete':
        manager.delete_user_dict_word(args.uuid)
    
    elif args.command == 'list':
        manager.list_words()
    
    elif args.command == 'import':
        manager.import_from_csv(args.csv_file)
    
    elif args.command == 'export':
        manager.export_to_csv(args.csv_file)

if __name__ == '__main__':
    main()