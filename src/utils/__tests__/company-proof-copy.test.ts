import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../i18n/locales/en.json';
import ja from '../../i18n/locales/ja.json';

const manufacturing = ja.industryManufacturing.proposal.sections;
const education = ja.industryEducation.proposal.sections[0].founder;
const legacyCase = readFileSync(resolve('src/content/cases/ja/legacy-core-system-cloud-migration.md'), 'utf8');
const griftCase = readFileSync(resolve('src/content/cases/ja/grift.md'), 'utf8');

describe('Japanese company and product copy', () => {
  it.each([
    [
      '70',
      manufacturing[31].p,
      '主な対象は九州・西日本の社員30〜300名の製造業です。',
    ],
    [
      '71',
      manufacturing[31].p,
      '社外に出せない記録を扱い、経営者が投資と担当者1〜2名の育成を決断できる会社が対象です。',
    ],
    ['72', manufacturing[33].p, '最初の1業務では、社員の方と、Excelや個人のパソコンに分かれた検査記録・図面・品質記録を整理します。'],
    [
      '73',
      manufacturing[33].p,
      '経営者も現場の方も、同じ記録を見て確かめられるようにします。',
    ],
    ['74', manufacturing[32].h2, '社員が手順書を探せる、社内の窓口を作る'],
    [
      '75',
      manufacturing[33].p,
      '手順書や規程、品質記録を社外に出さずに検索できる窓口を作り、実際の仕事で使います。',
    ],
    ['76', manufacturing[6].h2, '両手がふさがる作業を、どう記録するか'],
    [
      '77',
      manufacturing[34].p,
      '小型機器で計器を読み取る仕組みや、工場向けスマートグラスで手元を記録する仕組みも提案できます。社員の方が自分で直せる形で引き渡します。',
    ],
    [
      '79',
      education?.h2,
      'AI活用の相談は、データ整備から始まった',
    ],
    ['80', ja.works.items[4].description, '開発会社から依頼を受け、約8か月かけて記録の移し方と保管方法を設計しました。'],
    ['81', education?.body[1].p, '教務システム刷新と将来のAI活用に向けた相談から開始しました。'],
    [
      '83',
      ja.works.items[4].description,
      '3つのデータベースから約586万行を移し、学生ごとに出席や成績をたどれるようにしました。',
    ],
    [
      '85',
      legacyCase,
      'まとめたのは25年分の記録です。学生は約7,000名、出席は約450万件、成績は約13.4万件です。',
    ],
    [
      '88',
      ja.companyPage.engineerCafeBody,
      '福岡市エンジニア支援施設の多言語音声案内のOSS開発です（コード寄与率87.7%）。',
    ],
    [
      '90',
      ja.works.items[6].description,
      '大手製造業の研修やデータ分析企業向けの講座を担当しました。社内の機器でAIを動かす実習も開き、iPhoneで議事録を作る仕組みの開発には技術顧問として参加しました。',
    ],
    [
      '95',
      ja.companyPage.business[4].description,
      'ローカルLLM推論クラスタ研究、ロボティクス向けエッジ検証（Jetson Thor）、専門学校講師（2027年4月〜）、国際プログラミング資格の教育パートナー、福岡での生成AI展示会企画。',
    ],
    [
      '96',
      ja.companyPage.businessLead,
      'どちらも「事実を間に置く」理念から生まれ、セキュアな情報を自社で完結する形で提供する自社製品です。',
    ],
    ['97', ja.companyPage.businessLead, '自社製品は、Griftと工場向けスマートグラスの2つです。'],
    ['101', ja.companyPage.business[2].tagline, '現場の事実を記録'],
    [
      '103',
      manufacturing[11].p,
      '提携工場が製造する機器に、私たちが開発したソフトを組み合わせます。',
    ],
    ['104', ja.aboutPage.founderRole, 'ハンズオンAIエンジニア'],
    [
      '106',
      ja.aboutPage.founderValues,
      '自分（たち）で責任を持って腹をくくり、自分の意思で自由に道を決めて進みます。変わりたいと腹をくくった決裁者・会社と本気で伴走し、自走へ導きます。',
    ],
    [
      '107',
      ja.aboutPage.founderStrengths,
      '音楽・営業・エンジニアを経た「業界をまたぐ対話力」と、自分で動くものを作る「実装力」',
    ],
    [
      'G1',
      griftCase,
      '候補者本人が共有したGit履歴から、変えた箇所やテストの付け方など「確かめられる事実（検査値）」を取り出し、推薦・採用・アサインの根拠をつくるツール',
    ],
    [
      'G3',
      griftCase,
      '点数にしない：総合点や順位・合否はつけない。出すのは事実（検査値）であり、判断するのは人',
    ],
    [
      'G6',
      ja.companyPage.business[0].status,
      '対象は、SES・人材紹介の営業やコーディネーター、自社開発企業の採用担当・開発責任者、内製化を進める企業の推進担当です。',
    ],
    ['G15', griftCase, '正式版の価格は決定次第ご案内（現時点では個別相談）'],
  ] as const)('[%s] retains the required wording', (_number, actual, expected) => {
    expect(actual).toContain(expected);
  });

  it('keeps the "3 databases" figure of the works list on the linked case page', () => {
    expect(ja.works.items[4].description).toContain('3つのデータベース');
    expect(legacyCase).toContain('3つのデータベース');
  });

  it('keeps the client role, migration scope and independent interface team clear', () => {
    expect(legacyCase.replace(/^tags: .*$/m, '')).not.toMatch(/NDA|PostgreSQL|UTF-8|外部キー制約|Cor\.[はがの]/);
    for (const fact of [
      '私たちが実際に担当した仕事です', '学校名とシステム名は伏せています', '9か所', '30の表にある約586万行',
      '移行時のエラーは0件', '73件のうち54件', '氏名で検索', '件数が合うかを自動で照合',
      '記録を見られる人を業務に必要な範囲に限り', '誰が操作したか', '別のチームが開発し、2026年9月',
    ]) expect(legacyCase, fact).toContain(fact);
    const technical = ja.works.items[4].technicalDetails;
    expect(technical?.role).toContain('2次請け');
    for (const term of ['Google Cloud', 'PostgreSQL', 'UTF-8', '外部キー制約']) {
      expect(technical?.technology).toContain(term);
    }
  });

  it('introduces the representative with the named instrument maker and an unnamed staffing company', () => {
    expect(ja.aboutPage.founderLead).toContain(
      '株式会社ヤマハミュージックジャパンで技術営業、人材サービス企業で法人営業と業務改善アプリの内製を経験したのち、AIエンジニアとして',
    );
    // 紹介の文（ja.json 全体）に、人材の会社の社名は出さない。
    expect(JSON.stringify(ja)).not.toContain('リクルート');
  });

  it('keeps the staffing company unnamed in the English introduction and timeline too', () => {
    // 英語の紹介の文・年表・チーム紹介に、人材の会社の実の社名（Recruit。Recruitment は別語）は出さない。
    expect(JSON.stringify(en)).not.toMatch(/Recruit(?!ment)/);
    expect(en.aboutPage.founderLead).toContain('Yamaha Music Japan Co., Ltd.');
    expect(en.aboutPage.founderLead).toContain('a staffing services company');
    expect(JSON.stringify(en.aboutPage)).toContain('Joins a staffing services company');
  });

  it('keeps the sentence endings of the deck-aligned values polite (です・ます) inside one value', () => {
    // 資料の体言止めを、です・ます の文章の中にそのまま貼らない。1 つの値の中で文末をそろえる。
    const values: Array<[string, string]> = [
      ['aboutPage.lead', ja.aboutPage.lead],
      ['aboutPage.founderValues', ja.aboutPage.founderValues],
      ...ja.faq.questions.slice(1, 4).map(({ answer }, i): [string, string] => [`faq.questions[${i + 1}].answer`, answer]),
      ['industryManufacturing[11]', manufacturing[11].p],
      ['industryManufacturing[31]', manufacturing[31].p],
      ['industryManufacturing[33]', manufacturing[33].p],
      ['industryManufacturing[34]', manufacturing[34].p],
      ['industryEducation.founder.body[1]', education.body[1].p],
      ['companyPage.promise.items[0]', ja.companyPage.promise.items[0].body],
      ['companyPage.promise.items[1]', ja.companyPage.promise.items[1].body],
      ['companyPage.engineerCafeBody', ja.companyPage.engineerCafeBody],
      ['companyPage.business[2].description', ja.companyPage.business[2].description],
      ['industryEducation.proposal.sections[37]', ja.industryEducation.proposal.sections[37].p],
      ['companyPage.promise.items[2]', ja.companyPage.promise.items[2].body],
      ['companyPage.promise.items[3]', ja.companyPage.promise.items[3].body],
      ['aboutPage.supportStages.steps[0]', ja.aboutPage.supportStages.steps[0].description],
      ['aboutPage.supportStages.steps[1]', ja.aboutPage.supportStages.steps[1].description],
      ['aboutPage.supportStages.steps[2]', ja.aboutPage.supportStages.steps[2].description],
      ['companyPage.engagement.steps[0]', ja.companyPage.engagement.steps[0].description],
      ['companyPage.engagement.steps[1]', ja.companyPage.engagement.steps[1].description],
      ['companyPage.engagement.steps[4]', ja.companyPage.engagement.steps[4].description],
      ['servicePages.serviceLocalLlm.results.lead', ja.servicePages.serviceLocalLlm.results.lead],
      ['servicePages.serviceLocalLlm.next.items[1]', ja.servicePages.serviceLocalLlm.next.items[1]],
    ];
    const polite = /(です|ます|ました|ません|ください|ございます|でした)(（[^（）]*）)?[）)」]?$/;
    const bad = values.flatMap(([key, text]) =>
      text
        .split('。')
        .map((sentence) => sentence.trim())
        .filter((sentence) => sentence !== '' && !sentence.startsWith('※'))
        .filter((sentence) => !polite.test(sentence))
        .map((sentence) => `${key}: ${sentence}`),
    );
    expect(bad, `文末が です・ます でない文:\n${bad.join('\n')}`).toEqual([]);
  });

  it('states the ISMS scope in the same paragraph as the ISMS claim in the four responsibilities (ADR-0029)', () => {
    const jaBody = ja.companyPage.promise.items[2].body;
    const enBody = en.companyPage.promise.items[2].body;
    expect(jaBody).toContain('ISMS');
    expect(jaBody).toContain('ISMSの対象範囲は「ソフトウエアの受託開発および運用」です。');
    expect(enBody).toContain('ISMS');
    expect(enBody).toContain('The ISMS scope is “Contract development and operation of software.”');
  });

  it('makes Cor. the subject of the work, not the founder or a "dedicated engineer" (ja, en and llms.txt)', () => {
    // 2026-12-23 の代表の指摘（ADR-0022 の改訂）。一人の会社に見え、仕事が代表個人に付くように読めるため。
    const llms = readFileSync(resolve('src/pages/llms.txt.ts'), 'utf8');
    for (const text of [JSON.stringify(ja), llms]) {
      expect(text).not.toContain('専任エンジニア');
      expect(text).not.toMatch(/代表の寺田(?:が|自ら)/);
    }
    expect(JSON.stringify(en)).not.toMatch(/dedicated engineer|our founder(?:, Kousuke Terada,)? (?:works|handles|stays|builds|does)/i);
    for (const text of [ja.meta.home.description, ja.companyPage.lead]) {
      expect(text).toMatch(/内製化コンサルティング.*原因.*開発.*社員.*運用/);
    }
    expect(llms).toContain('ja.meta.home.description');
    expect(JSON.stringify(ja)).not.toContain('弊社');
    expect(en.meta.home.description).toContain('train staff to run their own systems');
  });

  it('has no staffing item in the company profile table, and does not list it in the page description or llms.txt (ja and en)', () => {
    // 会社概要の表に「体制」の項目は置かない。
    const labels = (rows: Array<{ label: string }>) => rows.map((row) => row.label);
    expect(labels(ja.companyPage.profile)).not.toContain('体制');
    expect(labels(en.companyPage.profile)).not.toContain('Team');
    expect(JSON.stringify(ja.companyPage.profile)).not.toContain('代表取締役1名');
    expect(JSON.stringify(en.companyPage.profile)).not.toContain('One representative director');
    // ページの説明文と llms.txt の項目の並びも、表と同じにそろえる。
    expect(ja.meta.company.description).not.toContain('体制');
    expect(en.meta.company.description).not.toMatch(/\bteam\b/i);
    expect(readFileSync(resolve('src/pages/llms.txt.ts'), 'utf8')).not.toContain('代表者・体制');
  });

  it('makes Cor. the subject of the team title (ja and en)', () => {
    expect(ja.aboutPage.teamTitle).toBe('ご相談から社員研修まで、私たちが担当します。');
    expect(en.aboutPage.teamTitle).toBe('We handle the work from the first conversation to staff training.');
    expect(en.aboutPage.teamTitle).not.toContain('CEO');
  });

  it('writes the same career in the team introduction (teamData) as in the founder lead', () => {
    const terada = ja.teamData.find((member) => member.id === 'kousuke-terada');
    expect(terada?.description).toContain(
      '株式会社ヤマハミュージックジャパンでの技術営業、人材サービス企業での法人営業を経て',
    );
    expect(terada?.description).not.toContain('メガベンチャー');
    expect(terada?.description).not.toContain('楽器メーカー');
  });
});
