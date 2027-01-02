import type { Translations } from '../../src/utils/i18n';

export const japaneseCompanyStructureCopy = {
  aboutPage: {
    structuralChallenges: {
      title: '日々の仕事で困ること',
      items: [
        {
          title: '何から変えればいいか分からない',
          description: 'どの作業に手をつけるか、今のシステムで足りるかを判断できません。',
        },
        {
          title: '部署ごとに数字が違う',
          description: '記録が別々のExcelファイルや個人のパソコンにあり、同じ数字を確認できません。',
        },
        {
          title: '検査記録を社外に出せない',
          description: '情報が外に漏れるのが心配で、外部のAIサービスに記録を渡せません。',
        },
        {
          title: '少しの変更にも時間がかかる',
          description: '試作を重ねても現場で使えず、直すたびに外注費と時間がかかります。',
        },
      ],
    },
    approachComparison: {
      columns: [
        {
          title: '開発と保守を外部に任せる',
          subtitle: '社外の担当者が直す',
          description: '仕組みの開発や保守を専門の会社に依頼します。',
          conclusion: '変更のたびに誰に頼み、費用と日数はどれくらいかかるかを確かめます。',
        },
        {
          title: '既存のサービスを使う',
          subtitle: '今ある機能を使う',
          description: '必要な機能がそろっていれば、新しく作る手間を省けます。',
          conclusion: '社外に出せない記録を扱えるか、独自の手順に合うかを確かめます。',
        },
        {
          title: '内製化を相談する',
          subtitle: '社内で運用できるようにする',
          description: '現場で原因を調べ、今の道具で足りない部分を一緒に作ります。',
          conclusion: '社員の方が日々の仕事を通じて、点検や変更の仕方を学びます。',
        },
      ],
    },
    supportStages: {
      title: 'ご相談から引き継ぎまでの3段階',
      lead: '最初は一つの仕事に絞ります。その仕事を担当する方と一緒に、原因を調べるところから始めます。',
      steps: [
        {
          title: '今のやり方を確かめる',
          description: '仕事の手順と記録を調べ、今の道具でどこまでできるか確かめます。必要に応じて試作し、長期の取り組みが必要な場合だけ、社員の育成を含む1〜3年の計画を立てます。',
        },
        {
          title: '現場で使う仕組みを作る',
          description: '最初の1業務について、効果の測り方を一緒に決めます。社員の方と必要な部分を開発し、実際の仕事で使い始めます。',
        },
        {
          title: '社員の方に引き継ぐ',
          description: '社内で情報を扱う環境を整え、誰が何を確認するかを決めます。AIを使う場合は、結果を確かめる方法も教えます。必要に応じてほかの仕事にも広げ、社員の方が運用できるようになったら支援を終えます。',
        },
      ],
    },
  },
  companyPage: {
    fit: {
      declineLead: '支援をお引き受けする前に、費用と進め方、社員の方が担当する範囲を確かめます。',
      declineTitle: 'お引き受けできない場合',
      declineItems: [
        '情報収集や無料のアイデア出しだけが目的の場合',
        '費用を抑えるために、品質や必要な工程を犠牲にする場合',
        '運用を引き継ぐ社員を決めず、すべてを外部に任せたい場合',
        '初回から決裁権を持つ方にご参加いただけない場合',
      ],
    },
    engagement: {
      title: '導入の流れと料金',
      steps: [
        {
          title: '初回対話（審査制）',
          description: 'ご相談内容が支援の条件に合うかを確認します。初回は、投資を決める方に、日々の仕事で困っていることと、社内で運用を引き継ぐ方について伺います。',
        },
        {
          title: '事前調査・見極め／30万円（最長1か月）',
          description: '今の仕組みで解決できれば、新たな導入は不要とお伝えします。必要な場合は、動く試作品で確かめます。※1',
        },
        {
          title: '最初の業務への本番導入／370万円〜（最長3か月）',
          description: '一つの仕事に絞り、社員の方と必要な仕組みを作ります。情報を守る環境を整え、日々の仕事を通じて運用方法を教えます。※2',
        },
        {
          title: '全社展開・領域拡張／個別見積',
          description: 'ほかの部署や仕事に広げたり、現場の機器とつないだりします。運用方法を決め、社員の方に引き継いだら支援を終えます。',
        },
        {
          title: '引き継ぎ後のご相談（顧問契約）',
          description: '年1回ほど効果を測り、ご相談を伺って改善策を提案します。保守契約は必須ではありません。',
        },
      ],
      taxNote: '表示金額は税別です。',
      notes: [
        '※1 試作品は私たちが調査に必要と判断した場合に作ります。納品や本番での利用は対象外です。',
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
