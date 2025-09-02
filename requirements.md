# 3Dモデルレンダラー(複数モデル対応)

## 要求事項(やりたいこと)

- ../vrm-talk4 の内容を引き継ぎつつ、2体の3Dモデルキャラクターが掛け合いで会話する動画を作るWebページ
- アニメーションサーバーはthree-vrmの公式サンプルをベースにする(https://github.com/pixiv/three-vrm/tree/release)
- UIと機能は ../vrm-talk4 に準拠
- シナリオ内の各シーンごとに話者を指定、その都度モーションを切り替えられるようにする
- シナリオフォーマットは scenario_format.json と test_scenario.json を参照すること
- 背景には1枚絵(PNG/JPG)を指定できるようにする

## 技術スタック

- three-vrm.js
- VOICEVOX
- JSON
- python
- ffmpeg
- VRMモデルデータ
- VRMAモーションデータ

