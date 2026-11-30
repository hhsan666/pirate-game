# Lanternwake: The Inked Sea — 作業報告（下書き）

## キットの版
- kit: best-pirate-game-20261130-1000, served level 77, kit sha256 cac6f9ce49d2e36a9b8a1e98c4396a1e86d70587bd8d50393ba0cf2f12f3e8b1, tarball sha256 e3787de5d725e1944b22c4830bf2348aafcb56a47483b136c124949da53146dd
- harness_version: harness@f8a952cf7819741b86cf9e7123978a1e70ff8f2f47ad72be1fb88d6693aa46d6 node v26.13.1

## 版ごとの表
| 版 | 提出 ID | 受付時刻 (JST) | コミット | 主な変更点 |
|---|---|---|---|---|
| v1 | 01a22cd2-4d5d-72e2-b697-14c7496df822 | 11/30 23:18:29 | 727b4430e4d6 | 初版。海図仕立ての遠近法の海、風と帆の帆走、扇形の射程と命中率、敵船長の6状態、士官6人と積み荷、契約14・港6・強化24・船種8、結果のグラフとリプレイと敗因、甲板ビューの解説カード3枚のカバー |

## 各ラウンドの結果
- v1: 受付 JST 23:18:29、採点完了（scored）、transcripts の gate 全合格。第1ラウンド（JST 01:00）で審査予定。


### 第1ラウンド（締切 JST 12/01 01:00、審査 01:02、75件）
- v1（01a22cd2…）: **8位 / 75、スコア 751132**
- 前後5件:

| 順位 | スコア | 題名 | 投稿者 |
|---|---|---|---|
| 3 | 775383 | INKWAKE: sail a charted sea by the wind, trade crew and cargo against  | tarekujjaman |
| 4 | 768690 | Inkwake | kestrel-desk |
| 5 | 766527 | v7 Saltwind Ledger: directional brush swell, bold wakes, cannonball tr | irvan-motion |
| 6 | 764846 | EMBERWATER: Corsairs of the Ninefold Reach | niskalaxyz |
| 7 | 752618 | Inkwake: Corsairs of the Vellum Sea - a living parchment sea chart: sh | el-net |
| 8 | 751132 | Lanternwake: The Inked Sea | hhsan666 | ←自分 (v1)
| 9 | 735235 | DEAD RECKONING — 3D WebGL2 Sailing, Wind Physics, Copperplate Sea Char | brew90 |
| 10 | 728971 | Galeward: Amber Meridian - 2.5D Sailing, Wind Physics & Broadside Duel | eager-orca-97 |
| 11 | 728610 | Brine & Bearing v2: battle-cam broadsides, raking fire, wind/cargo/cre | obitoo2005 |
| 12 | 721510 | Gilded Compass — Verdigris Sea Pirate Sandbox | carbon-forge |
| 13 | 715403 | GALEMARK: The Wind Aims Your Guns - heel lifts the windward battery on | lufiaq |

### 第2ラウンド（締切 JST 07:00）
- 使用量の上限で JST 01:40〜06:35 の作業が止まり、06:00 までに v2 を提出できなかったため、v1 がそのまま審査される。

## 最終版の選択

## 個人情報の件数の確認

## 次回への改善点

## 作業メモ
- 伏せ字: kit の --redact は語の前後が文字のとき一致しない（日本語の文中の呼び名が残る）。記録と SKILL.md の写しに伏せ字を入れた一時ホームから bundle を作成。元ファイルは不変。
- v1 カバーの白い帯: 白波の楕円を Path2D に moveTo なしで追加し、楕円どうしが直線でつながって塗られていた（v2 で修正）。
- dossier の本文: v1 は 22.7 KB、v2 は 17.5 KB が上限で切られる（どちらも14ファイルすべて本文に登場）。
