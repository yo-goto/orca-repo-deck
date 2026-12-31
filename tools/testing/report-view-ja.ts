import type { MessageKey } from './report-view-messages.ts';

// Japanese texts of the verification report. A missing key is a type error.
export const JA: Readonly<Record<MessageKey, string>> = {
  language: '日本語',
  themeLabel: 'ライトとダークの色の切り替え',
  title: '検証レポート',
  intro: 'kill matrix・コスト・台帳から作った図です。数値は削除の根拠ではなく、調査の入口として読みます。',
  missing: '欠け:',
  killMatrixMissing: 'kill matrix が読めないため、この図は描けません（0 件という意味ではありません）。',
  scatterTitle: 'コスト × 固有検出数',
  scatterNote:
    '横軸は、ファイルの時間をテスト数で等分した推定値。縦軸は、そのテストだけが検出する変異の数（どちらも平方根の目盛り）。右下（高コストで固有検出なし）は、調べる入口であって削除の証拠ではありません。',
  scatterLabel: 'コストと固有検出数の散布図',
  noCost: 'コスト不明',
  costsMissing: 'コストのレポートがないため、横軸の位置は決められません（左端の「コスト不明」に置きます）。',
  tiersNote:
    '色（保護 / 採用 / 候補）の分類には、台帳と、全テストのコストが要ります。足りないので unknown にしています。',
  incompleteSummary: 'incomplete のテスト {0} 件（検出能力の根拠から外しています）',
  matrixTitle: '仕様（台帳の不変条件）× 検証手段（テストの層）',
  matrixNote:
    'セルは、その不変条件のテストが検出する変異のうち、その層のテストも検出している割合（色の強さ）と件数。自分の層は常に 100%。他の層が濃いほど、別の手段でも確かめられています。赤の斜線は kill matrix にそのテストがない不変条件、灰色はテストはあるが検出した変異が観測できない不変条件です。',
  matrixLabel: '仕様と検証手段のマトリクス',
  ledgerMissing: '台帳（docs/invariants.md）がありません。',
  testNotInMatrix: '{0}: kill matrix にテストがありません',
  noKillsObserved: '{0}: このテストが検出する変異は観測されていません',
  heatmapTitle: '冗長性（テストファイル × テストファイル）',
  heatmapNote:
    '濃いほど、検出する変異の集合が似ています（Jaccard 係数。{0} 未満は空白）。似ているのは同じ変異を検出しているというだけで、別の仕様・層・回帰を確かめているかもしれません。削除の証拠ではなく、調査の入口です。ホバーでファイル名を表示します。',
  heatmapLabel: 'テストファイル間の冗長性のヒートマップ',
  emptySummary: '検出した変異が観測できないファイル {0} 件（類似度は計算できないので描いていません）',
};
