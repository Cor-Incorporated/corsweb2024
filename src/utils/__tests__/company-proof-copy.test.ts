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
      '重点対象は九州・西日本を中心とした社員30〜300名の製造業です（全国対応・医療/士業/建設/教育等も対応）。',
    ],
    [
      '71',
      manufacturing[31].p,
      '社外に出せない知識資産があり、経営者が投資と担い手1〜2名の育成を決断できる会社と伴走します。',
    ],
    ['72', manufacturing[33].p, '散在データの整備'],
    [
      '73',
      manufacturing[33].p,
      'Excelや個人PCに散った検査記録・図面・品質記録を整え、経営から現場まで誰もが同じ事実を見られる基盤へ統合します。',
    ],
    ['74', manufacturing[32].h2, '社内問い合わせ窓口'],
    [
      '75',
      manufacturing[33].p,
      'パイロット本番導入の第1号システムとして、手順書・規程・品質記録に即答する窓口を、データを社外に出さない形で構築します。',
    ],
    ['76', manufacturing[6].h2, '現場エッジ連携'],
    [
      '77',
      manufacturing[34].p,
      '領域拡張として、小型機器による計器読み取りや工場向けスマートグラスでの手元記録へ展開します。すべて自社で直せる形で引き渡します。',
    ],
    [
      '79',
      education?.h2,
      'AI活用の相談が、実際はデータ整備から始まりました。事実を一か所にそろえることがすべての土台でした。',
    ],
    ['80', ja.works.items[4].description, '期間：約8か月／役割：データ基盤の移行・設計・整備'],
    ['81', education?.body[1].p, '教務システム刷新と将来のAI活用に向けた相談から開始しました。'],
    [
      '83',
      ja.works.items[4].description,
      '3つのDBをクラウドPostgreSQLへ移行しました（30テーブル・約586万行・エラー0件、文字コード統一）。',
    ],
    [
      '85',
      legacyCase,
      '25年分の学生約7,000名・出席約450万件・成績約13.4万件を統合し、自動件数照合・多国籍氏名検索・安全設計（最小権限・監査ログ）を構築しました。2026年9月に稼働した別チームの新画面を支えました。',
    ],
    [
      '88',
      ja.companyPage.engineerCafeBody,
      '福岡市エンジニア支援施設の多言語音声案内のOSS開発です（コード寄与率87.7%）。',
    ],
    [
      '90',
      ja.works.items[6].description,
      '大手製造業での研修、ローカルLLMワークショップ、データ分析企業向けLLM講座、iPhoneローカルAI議事録の技術顧問。',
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
      '提携OEM工場からのハードウェア供給とCor.独自ソフトを組み合わせ、内製化支援の次の一手として提案します。',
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
    expect(ja.works.items[4].description).toContain('3つのDB');
    expect(legacyCase).toContain('データベース3つ');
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
      ['faq.questions[1].answer', ja.faq.questions[1].answer.split('\n')[0]],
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
      ['faq.questions[5].answer', ja.faq.questions[5].answer],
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

  it('names the dedicated engineer, not the representative, as the one who does the work (ja.json, no exceptions)', () => {
    // 仕事をする主語は「専任エンジニア」。「代表」は人の紹介と署名にだけ使う。
    // 例外は置かない。/about のチームの題と、会社概要の体制の行も、主語は「専任エンジニア」にする。
    const pattern = /代表が|代表は|代表も|代表自ら|代表みずから|代表の寺田が|代表による|代表一貫/;
    const hits: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') {
        if (pattern.test(value)) hits.push(`${path}: ${value}`);
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${path}[${index}]`));
      } else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) walk(item, path ? `${path}.${key}` : key);
      }
    };
    walk(ja, '');
    expect(hits, `「代表」を仕事の主語にしている行:\n${hits.join('\n')}`).toEqual([]);
  });

  it('has no staffing item in the company profile table, and does not list it in the page description or llms.txt (ja and en)', () => {
    // 会社概要の表から「体制」の項目を外した。一人であることを、項目として言わない。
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

  it('makes the dedicated engineer the subject of the team title (ja and en)', () => {
    expect(ja.aboutPage.teamTitle).toBe('専任エンジニアが、計画から内製化まで伴走します。');
    expect(en.aboutPage.teamTitle).toBe('Our dedicated engineer works with you from planning to in-house operation.');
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
