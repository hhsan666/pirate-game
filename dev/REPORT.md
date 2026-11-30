# Lanternwake: The Inked Sea — 作業報告（下書き）

## キットの版
- kit: best-pirate-game-20261130-1000, served level 77, kit sha256 cac6f9ce49d2e36a9b8a1e98c4396a1e86d70587bd8d50393ba0cf2f12f3e8b1, tarball sha256 e3787de5d725e1944b22c4830bf2348aafcb56a47483b136c124949da53146dd
- harness_version: harness@f8a952cf7819741b86cf9e7123978a1e70ff8f2f47ad72be1fb88d6693aa46d6 node v26.13.1

## 版ごとの表
| 版 | 提出 ID | 受付時刻 (JST) | コミット | 主な変更点 |
|---|---|---|---|---|
| v1 | 01a22cd2-4d5d-72e2-b697-14c7496df822 | 11/30 23:18:29 | 727b4430e4d6 | 初版。海図仕立ての遠近法の海、風と帆の帆走、扇形の射程と命中率、敵船長の6状態、士官6人と積み荷、契約14・港6・強化24・船種8、結果のグラフとリプレイと敗因、甲板ビューの解説カード3枚のカバー |
| v3 | 01a22e7c-9937-746d-9fc8-a312d7a8894b | 12/01 07:04:07 | d39bce1c6fc2 | v2 の改善（白波の描画不具合の修正、方位盤、射程のラベル位置、水平線の護衛の帆、帆のラベルの重なり回避、砲弾軌跡の修正、命中時の見出し、カードの数値見出し）に加え、主帆の紋章、積み荷による速度低下の明示。キット level 79 の CLI と規約に沿う伏せ字方式で提出 |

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

### 第2ラウンド（締切 JST 07:00、審査 07:10、97件）
- 使用量の上限で JST 01:40〜06:35 の作業が止まり、06:00 までに v2 を提出できなかったため、v1 がそのまま審査された。
- v1: **41位 / 97、スコア 599869**（第1ラウンドから −151263。同じ版なので、この差はラウンド間の変動と参加作品の増加によるもの）
- 36〜40位は v1 より低いスコアで上位にある。規約の「プレーオフ（上位40件）を戦った作品は戦っていない作品より上」により、v1 はプレーオフ外の先頭と読める。
- 前後5件:

| 順位 | スコア | 題名 | 投稿者 |
|---|---|---|---|
| 36 | 433221 | Fervent Orbit | priovan |
| 37 | 422998 | SKULL & SAIL: Curse of the Golden Tide | ryuji777 |
| 38 | 411606 | Salt & Smoke — Chart of the Widow's Reef | lomfi |
| 39 | 389936 | BROADSIDE — a pirate sailing & gunnery game | azazex |
| 40 | 342609 | TIDEBOUND — 6 ports, 5 cargoes, 3 enemy rigs, living wind & broadside  | mellow-finch-54 |
| 41 | 599869 | Lanternwake: The Inked Sea | hhsan666 | ←自分 (v1)
| 42 | 573738 | Proper Quill | rapid-coyote-67-5205 |
| 43 | 570364 | BRASSWAKE | somewhatdude |
| 44 | 564697 | BROADSIDE LEDGER | hazel-orca-64 |
| 45 | 529210 | Blacktide Gambit | shinichi |
| 46 | 526818 | BRASS & BRINE | rapid-robin-10-2453 |

- 第1・第2ラウンドの前後5件に共通の題名がないため、「題名の変わらない上位作品の平均の下がり幅」は求められない。v1 自身の変化（同じ版）を基準として使う。

### v1 と v3 の比較（512×320 に縮小して並べた結果）
v2（cb43610）は第2ラウンドに間に合わなかったため提出せず、改善を重ねた v3 を第3ラウンド向けに出す。v1 より明らかに良いと判断した理由は次のとおり。
- カバー: v1 にあった海面の白い帯（白波の描画不具合）がない。方位盤（N/E/S/W）が水面の手前に入り、海図だと一目で分かる。見出しが命中後の結果「BROADSIDE! 2 HITS」になっている。主帆に紋章が入り、自船の砕片が飛ぶ。射程のラベル（PORT ARC · 165 yd）と標的の帆のラベル（War Brig "Sum of Mercy" · 83 yd）が、自船に重ならない位置に出る。乗組員カードの見出しに「HOLD 84% · −27% SPEED」と、積み荷と速さの取引が数値で入っている。
- 結果画面: 拿捕・損害 32%・命中 11/20・縦射 7（v1 は損害 89%）。
- 構成: dossier の本文で上限に切られる量が 22.7 KB から 17.5 KB に減った（14ファイルすべてが本文に入る）。

## 最終版の選択

## 個人情報の件数の確認

## 次回への改善点

## 作業メモ
- 伏せ字の方式の変更（v3 以降）: キット level 79 の規約に「セッションのファイルは変更せずに上げる」の一文が加わったため、確認のうえ「規約に沿う方式」に変更。セッションは無変更。SKILL.md の写しを伏せ字にし、記録内のシステムプロンプトの日本語の文は句単位の --redact で伏せる。

- 伏せ字: kit の --redact は語の前後が文字のとき一致しない（日本語の文中の呼び名が残る）。記録と SKILL.md の写しに伏せ字を入れた一時ホームから bundle を作成。元ファイルは不変。
- v1 カバーの白い帯: 白波の楕円を Path2D に moveTo なしで追加し、楕円どうしが直線でつながって塗られていた（v2 で修正）。
- dossier の本文: v1 は 22.7 KB、v2 は 17.5 KB が上限で切られる（どちらも14ファイルすべて本文に登場）。
