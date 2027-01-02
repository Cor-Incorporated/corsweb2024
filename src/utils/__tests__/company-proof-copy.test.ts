import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../i18n/locales/en.json';
import ja from '../../i18n/locales/ja.json';

const manufacturing = ja.industryManufacturing.proposal.sections;
const education = ja.industryEducation.proposal.sections[0].founder;
function readCase(locale: 'ja' | 'en', slug: string) {
  return readFileSync(resolve('src/content/cases', locale, slug + '.md'), 'utf8');
}

const legacyCase = readCase('ja', 'legacy-core-system-cloud-migration');
const griftCase = readCase('ja', 'grift');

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
      '来館者が自分の言葉で設備や催しを尋ねられる音声案内を開発しました。プログラムは「Engineer Cafe Navigator」として公開しています。',
    ],
    [
      '90',
      ja.works.items[6].description,
      '同じ受付メモで返事を比べる教材を作りました。企業研修を担当し、議事録作成の仕組みづくりにも技術顧問として参加しました。',
    ],
    [
      '95',
      ja.companyPage.community.description,
      '複数の機器で社内用のAIを動かす研究と、ロボット向け機器（Jetson Thor）の検証を進めています。国際プログラミング資格の教育パートナーとして、福岡で人材育成にも取り組んでいます。',
    ],
    [
      '95-status',
      ja.companyPage.community.status,
      '専門学校での授業は2027年4月からの予定です。福岡での生成AI展示会はエンジニアカフェと構想を練っています。',
    ],
    ['96', ja.companyPage.businessLead, '現場の困りごとを伺い、必要な開発と社員の方への研修を引き受けます。'],
    ['97', ja.companyPage.businessLead, '自社製品は、採用面談に使うGriftと、工場で手元の作業を記録するスマートグラス用ソフトウェアです。'],
    ['101', ja.offerings.glasses.description, '社内では、メガネで撮った手書きのメモを文書に写すところまで確かめました。'],
    ['101-status', ja.offerings.glasses.status, '機器は提携工場が製造し、私たちは作業の記録を残すソフトウェアを担当します。'],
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
      ja.offerings.grift.status,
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
      '学生の記録に重複が見つかりました。', '重複を取り除き', '成績を取り込む手順も修正', '記録を移し直しました。', '73件のうち54件', '氏名で検索', '件数が合うかを自動で照合',
      '記録を見られる人を業務に必要な範囲に限り', '誰が操作したか', '別のチームが開発し、2026年9月',
    ]) expect(legacyCase, fact).toContain(fact);
    const technical = ja.works.items[4].technicalDetails;
    expect(technical?.role).toContain('2次請け');
    for (const term of ['Google Cloud', 'PostgreSQL', 'UTF-8', '外部キー制約']) {
      expect(technical?.technology).toContain(term);
    }
  });

  it('distinguishes the final migration from the first run in both languages', () => {
    const englishCase = readCase('en', 'legacy-core-system-cloud-migration');
    for (const fact of ['duplicate student records', 'ran the transfer again', '5.86 million rows across 30 tables']) {
      expect(englishCase).toContain(fact);
    }
    for (const fact of ['開発会社から', '約586万行', '重複', '件数を照合']) {
      expect(ja.companyPage.promise.note).toContain(fact);
    }
    for (const fact of ['subcontractor', '5.86 million rows', 'duplicates', 'compared record counts']) {
      expect(en.companyPage.promise.note).toContain(fact);
    }
    for (const text of [
      legacyCase, englishCase, ja.companyPage.promise.note, en.companyPage.promise.note,
      ja.works.items[4].description, en.works.items[4].description,
    ]) {
      expect(text).not.toMatch(/エラー(?:は)?[0０]件|(?:zero|0|no) (?:migration )?errors|error-free/i);
    }
  });

  it.each(['ja', 'en'] as const)('keeps verifiable case details in %s', (lang) => {
    const locale = lang === 'ja' ? ja : en;
    const cafe = readCase(lang, 'engineer-cafe-navigator');
    expect(cafe).toContain('https://github.com/EngineerCafeJP/engineercafe-navigator');
    expect(cafe).toContain('ISC');
    expect(cafe).toContain(lang === 'ja' ? 'メインホール' : 'main hall');
    expect(cafe).toContain(lang === 'ja' ? '予定表' : 'event schedule');
    for (const text of [cafe, locale.companyPage.engineerCafeBody, locale.works.items[1].description]) {
      expect(text).not.toMatch(/87\.7%|1,?506|LangGraph|Google Cloud/);
    }

    const survey = readCase(lang, 'survey-platform-renewal');
    const creative = readCase(lang, 'creative-workflow');
    const housing = readCase(lang, 'floor-plan-prototype');
    const items = locale.works.items;
    const jp = lang === 'ja';

    expect(survey).toContain(jp ? '一つの会話を1行' : 'one row');
    expect(survey).toContain(jp ? '最大15組' : 'up to 15 question-and-answer pairs');
    expect(housing).toContain(jp ? '2025年2月' : 'February 2025');
    // 当時の開発記録にある全体の項目数。実行回数や通過件数とは区別する。
    expect(survey).toContain('2,544');
    expect(survey).toContain(jp ? '3月14日の開発記録' : 'March 14 development report');
    expect(survey).toContain(jp ? '2月25日' : 'February 25');
    expect(survey).toContain(jp ? '翌日' : 'next day');
    expect(items[3].description).toContain(jp ? '試作版を引き継ぎ' : 'took over a chat prototype');
    for (const text of [survey, items[3].description]) {
      expect(text).toContain(jp ? 'テスト用の会話例' : 'sample conversations');
      // 開発環境で作られた会話数は利用実績ではない。
      expect(text).not.toMatch(/484|27本|27 (?:automated )?workflows|決まった順に質問するアンケート|questionnaire followed a fixed sequence/i);
    }

    for (const text of [creative, items[2].description]) {
      expect(text).toContain('Gemini');
      expect(text).not.toMatch(/原稿と写真|draft copy and edit photos/i);
    }
    expect(creative).toContain(jp ? '試験提供中' : 'still in preview');
    expect(creative).toContain(jp ? 'この時点では会員の残り回数は減りません' : 'same number of attempts left');
    expect(creative).toContain(jp ? '2週間' : 'Two weeks');
    expect(creative).toContain(jp ? '本番の画面' : 'in production');
    for (const text of [housing, items[5].description]) {
      expect(text).toContain(jp ? '敷地図' : 'site plan');
      expect(text).toContain(jp ? '5種類から27種類' : '5 types of labels to 27');
      expect(text).toContain(jp ? '営業担当者' : 'buyer');
      expect(text).toContain(jp ? 'お客様の希望を言うだけで' : 'automatically generates floor plans');
      expect(text).not.toMatch(/仕入れ|採算|試作|land acquisition|buying a lot|\bprototype\b/i);
    }
    expect(housing).toContain(jp ? '台所の位置まで戻って' : 'tries a different spot for the kitchen');
    expect(housing).toContain(jp ? '6月10日' : 'June 10');
    expect(housing).toContain(jp ? '翌日' : 'next day');
    expect(items[5].tag).toBe(jp ? '開発実績' : 'Client project');
    expect(items[5].name).toContain(jp ? '敷地図から間取り図を自動生成' : 'automatically generates floor plans from site plans');
    expect(items[7].tag).toContain(jp ? '開発中' : 'in development');
  });

  it('distinguishes public teaching materials, training and advisory work', () => {
    const training = readCase('ja', 'ai-training-and-advisory');
    for (const fact of [
      'この教材の開発とは別に', '大手製造業で研修', 'データ分析企業向けに文章を扱うAIの講座',
      '社内の機器でAIを動かす実習', 'iPhone上でAIが議事録を作る仕組み', '技術顧問として参加',
    ]) expect(training).toContain(fact);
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
      ['companyPage.community.description', ja.companyPage.community.description],
      ['companyPage.community.status', ja.companyPage.community.status],
      ['offerings.glasses.description', ja.offerings.glasses.description],
      ['offerings.glasses.status', ja.offerings.glasses.status],
      ['offerings.grift.status', ja.offerings.grift.status],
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
