import type { Translations } from '../../src/utils/i18n';

export const japaneseCompanyStructureCopy = {
  aboutPage: {
    structuralChallenges: {
      title: '単なる「AIへの興味」ではなく、経営と現場のこんな構造課題を抱えていませんか？',
      items: [
        {
          title: '先々の姿が描けない',
          description: '自社を変革したいが、どの業務から見直すべきか、既存システムで足りるのかも含めて判断できない。',
        },
        {
          title: 'データが散らばっている',
          description: '記録がExcelや個人PCに散在しており、立場や部署によって見ている数字・事実が違う。',
        },
        {
          title: '機密をクラウドに出せない',
          description: '検査記録など社外に出せない資産があり、情報漏えいが心配でクラウドAIに乗せにくい。',
        },
        {
          title: 'PoC疲れ・外注依存',
          description: '外注や実証実験を繰り返すばかりで現場に定着せず、改修のたびに費用と時間がかかり続ける。',
        },
      ],
    },
    approachComparison: {
      columns: [
        {
          title: '一般的な受託開発',
          subtitle: '作って納めるモデル',
          description: '曖昧なPoCを繰り返しやすく、保守契約で囲い込まれる。',
          conclusion: '外注依存が続く：現場で直せず、改修のたびに費用と時間がかかり続ける。',
        },
        {
          title: '既存のSaaS・クラウドAI',
          subtitle: '道具を貸すモデル',
          description: 'すぐ使えて便利（既存で足りる領域は積極的に活用すべき）。',
          conclusion: '残る限界：機密データや、自社独自の業務に合わせきれない領域が残る。',
        },
        {
          title: 'Cor.（内製化支援）',
          subtitle: '線引きから伴走',
          description: '既存SaaSで足りる領域と、社内に作るべき領域を中立に線引き。',
          conclusion: '売るのは「自走できる状態」：パイロット本番導入から「選ぶ・作る・回す」を社内に残す。',
        },
      ],
    },
    supportStages: {
      title: '内製化支援と伴走の3段階',
      lead: 'いきなり全社システムを作らず、「見極め → 最初の1業務で本番稼働 → 手離れ」の3段階で確実に自走へ導きます。',
      steps: [
        {
          title: '見直しと見極め',
          description: '業務棚卸しとデータ診断を実施します。既存で足りる領域と作る領域を切り分け（必要に応じMVPで確認）、本当に必要な場合のみ1〜3年計画を描き、担い手を育てます。',
        },
        {
          title: '共に創る',
          description: '優先度の高い「最初の1業務」に絞ったパイロット本番導入です。効果測定指標を合意し、専任エンジニアが社員と本番稼働する仕組みを開発し、作り方ごと社内に残します。',
        },
        {
          title: '自走へ導く',
          description: '社内で完結するセキュア環境（ローカルAI等）と、責任分界・AI動作確認の運用ルールを整えて引き渡します。必要に応じて他業務へ展開後、完全に手を離します。',
        },
      ],
    },
  },
  companyPage: {
    fit: {
      declineLead: '本気で変革に挑む決裁者の方とだけ向き合うため、「お受けしない基準」と「プロとして背負う責任」を明確にしています。',
      declineTitle: 'お断りしているケース',
      declineItems: [
        '「なんとなく変えたい」程度の情報収集や、無料のアイデア出しのみが目的の場合',
        '投資リスクから目を背け、品質や工程を削る無理な値引き・妥協を求められる場合',
        '社内の担い手をアサインせず、「お金を払うから全部やってほしい」と丸投げを望まれる場合',
        '決裁権をお持ちの方が最初から対話の場にご同席いただけない案件',
      ],
    },
    engagement: {
      title: '導入の流れと料金',
      steps: [
        {
          title: '初回対話（審査制）',
          description: 'お問い合わせ内容をもとに当社の支援基準との合致を確認します。本気で変革に挑む決裁者とは、時間を区切らず徹底的に対話します。',
        },
        {
          title: '事前調査・見極め／30万円（最長1か月）',
          description: '既存活用で済む場合は「新規導入不要」と提案します。必要と当社が判断した場合は動くMVP（検証用試作※1）で事実を確認します。',
        },
        {
          title: '自走基盤構築／370万円〜（最長3か月）',
          description: '優先1業務に絞り、専任エンジニアが社内担当者と一緒に本番稼働する第1号システム・セキュア環境・自走体制を短期構築します。※2',
        },
        {
          title: '全社展開・領域拡張／個別見積',
          description: '確立した土台をもとに他部署・他業務への横展開やエッジ連携へ拡張し、運用ルール整備・引き継ぎ完了により手離れします。',
        },
        {
          title: '手離れ後｜顧問契約',
          description: '定期健診のように年1回ほど効果測定と相談を受け、次の一手をご提案します。保守契約での囲い込みは行いません。',
        },
      ],
      taxNote: '表示金額は税別です。',
      notes: [
        '※1事前調査のMVPは当社が見極めに必要と判断した場合に作成する検証用試作であり、本番運用・納品対象外です。',
        '※2期間上限3か月。延長・遅延時は別途契約',
      ],
    },
  },
};

export function companyStructureCopy(t: Translations): typeof japaneseCompanyStructureCopy {
  const { structuralChallenges, approachComparison, supportStages } = t.aboutPage;
  const { engagement, fit: { declineLead, declineTitle, declineItems } } = t.companyPage;
  return {
    aboutPage: { structuralChallenges, approachComparison, supportStages },
    companyPage: { fit: { declineLead, declineTitle, declineItems }, engagement },
  };
}

type CopyTree = string | readonly CopyTree[] | { readonly [key: string]: CopyTree };

export function copyEntries(copy: CopyTree, prefix = ''): Array<[string, string]> {
  if (typeof copy === 'string') return [[prefix, copy]];
  return Object.entries(copy).flatMap(([key, value]) => copyEntries(value, prefix ? `${prefix}.${key}` : key));
}
