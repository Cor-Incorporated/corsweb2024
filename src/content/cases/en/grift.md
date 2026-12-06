---
title: "Grift — An OSS Tool to Extract Verifiable Facts from Git History"
description: "Grift is an in-house product that extracts verifiable facts (observed values), rather than scores, from engineers' git history. We share the background and architecture behind pivoting from an estimation support web app to an open-source CLI and a recommendation support tool for staffing agencies and SES providers."
category: "grift"
tags: ["Grift", "OSS", "CLI", "git", "Staffing Agencies", "SES", "Recruitment"]
publishedAt: 2026-06-30
updatedAt: 2026-10-31
summary: "Grift is an in-house product that extracts \"verifiable facts\" from an engineer's git history. It assigns neither scores nor rankings. Because it does not use AI (LLMs) for measurement, it yields the same results no matter who runs it, allowing recipients to verify the findings. The CLI is released as open-source software under the MIT license."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "92d26c78e71f85ffc2d99e813ff8a5bfbf74831b58fad124e71123235dc972f6"
translatedAt: "2026-12-06T11:41:00.692Z"
translationModel: "gemini-3.8-flash"
---

<!--
執筆ガイドライン（terisuke向け）:
本文は以下の4見出しで構成してください。各 ## はそのまま記事内に表示されます。
  ## 課題      — 顧客が抱えていた問題・背景
  ## アプローチ — どう考え、どんな方針で臨んだか
  ## 実装      — 実際に作ったもの・技術的なポイント
  ## 成果      — 結果・効果（数値があれば具体的に。NDA案件は抽象化し securityNote を設定）
NDA・機密案件では具体名や数値をぼかし、frontmatter の securityNote を有効化してください。
2026-10-20: 見積支援Webアプリ時代の本文を、CLI への方針転換後の内容に書き換えた（ADR-0022）。
2026-10-25: 観測の層を report-v2（作業領域・変更リズム・検証の形・役割）と grift project / align まで広げ、サイトの訳語と CLI の語の対応表を置いた。
2026-10-26: 「実装」に TEP の 4 つの段階の平易な説明と、griftai.org の TEP ページへのリンクを足した。
2026-10-27: 0.9.0 のレポートの形（先頭の進め方の文と面談の問い、本人の同意の条件、観点の呼び名）と、0.9.0 の公開を足した。
2026-10-28: 0.9.1 の公開を「成果」に足した（日付は PyPI に上げた日。#446 の手順で確かめる）。
2026-10-30: 0.9.2 の変更（Docker で実行、grift update、grift contribute の同意後の表示、リポジトリの文脈の年とタグの頻度）を「実装」と「成果」に足した。0.9.2 は 2026-10-31 に PyPI へ公開（Release v0.9.2）。2026-10-31 に公開日を「成果」に足した。同日、release/v0.9.2 の CHANGELOG（c7e2a6e）と突き合わせ、grift update・grift contribute・文脈の表示の書き方を CHANGELOG と docs/usage.md に揃え、定義の版が変わったことを「成果」に足した。
-->

## Challenges

When recommending candidates to client companies, recruiters at staffing and SES (System Engineering Services) firms need to explain *why* they are putting this person forward. Yet the materials at hand are almost entirely limited to resumes and interview impressions. Even if a resume says "5 years of Java," it conveys nothing about the substance of their work—what kinds of changes they made or how they verified them along the way.

Meanwhile, "activity metrics" like GitHub contribution graphs and commit counts can now be easily inflated using generative AI and coding agents. Mere volume is no longer reliable grounds for a recommendation. On the other hand, compressing everything into a single score erases what was measured, over what time period, and against what base population, turning it into a blunt screening tool. Neither those making recommendations nor those being recommended had access to verifiable evidence.

## Approach

Grift began in February 2026 as a web application supporting estimates for contract development. While investigating the grounds for estimation, we realized that the most dependable evidence was the git history that engineers had accumulated themselves, and in August 2026, we carved out the measurement component as a command-line tool. In September, we discontinued the legacy web application and pivoted toward supporting sales representatives at staffing and SES firms.

In our design, we established three commitments upfront:

- No scoring: We provide observed values; humans make the judgments. We produce no composite scores, rankings, pass/fail decisions, or tiers, and every metric always includes both a numerator and a denominator.
- Identical results every time: No AI (LLMs) is used for measurement. Given the same repository and the same version, anyone running it will get the exact same numbers.
- Nothing sent anywhere: It runs entirely on the local machine. Whether to share it, and which repositories to include, is decided solely by the individuals themselves.

Alongside these, we established a 7-article code of conduct—including "do not interpret absence negatively," "do not screen out candidates solely on metrics," and "do not measure others without their consent"—and decided that any usage violating these standards must not be referred to by the method's name, TEP (Technical Evidence Pipeline).

## Implementation

The Grift CLI extracts observations like the following strictly from git history:

- Attribution distinction: Distinguishes who did the work across 11 classifications, including the individual's original commits, work by others, bots, generated or vendor artifacts, and history inherited from upstream forks.
- Test co-change: The proportion of commits where production code changes were accompanied by test changes in the same commit.
- Corrective rework and path retouch: The proportion of rework or re-touching of recently modified files (recorded as tendencies, not used for pass/fail judgments).
- Repository context: Active working days, number of contributors and the top author's share, proportion of changes made via code reviews, and more.

The `report-v2` command added in v0.6 introduces layers that provide insight into an individual engineer's work patterns. All of these include numerators and denominators, and none represent assessments of job titles or abilities.

- Work surface (`surface_profile`): How many changes occurred across which domains, categorized into 11 classifications: test / docs / CI/CD / platform / data / observability / frontend / backend / config / generated & vendor / other.
- Change rhythm (`change_rhythm`): Days on which changes were submitted out of the most recent 180 days, and the intervals between submissions (median, 90th percentile, proportion of follow-ups within 2 days, and proportion of gaps of 30 days or more). This does not measure working hours or motivation.
- Verification profile (`verification_profile`): Proportion of commits that touched tests and their types (unit / integration / e2e / contract / unknown), and the proportion of fix commits that were accompanied by tests.
- 4 dimensions of roles (`role_profile`): Composed only of domain / work_type / time / process_position, without collapsing into a single job title. Output only when an identity with recorded personal consent is present.

Alignment with project requirements is also performed without assigning ranks. The project side declares the required domains, verification, rhythm, and inputs using `grift project`, and `grift align` lines them up side by side with the candidate's observations across each axis. The alignment produces only one of five states: overlap, outside_declared_range, observed_zero, not_observed, or not_declared; no overall scores, rankings, or pass/fail determinations are calculated. When viewed at the team level with `--team`, it displays only the number of people meeting the requirements; to prevent individuals from being identified, no aggregation is performed if there are fewer than 3 people.

When the base population is under 20, rates are omitted and only counts are shown; unobserved items are reported not as "no track record," but as "not observed" accompanied by a reason. `grift verify` recalculates saved reports under identical conditions and returns match, mismatch, or unverifiable, allowing the recipient to verify whether reports have been altered or contain discrepancies.

Starting with 0.9.0, a concise statement describing the way of working visible from the records is included at the top of the Markdown output in `grift actor`. It details the categories of changes made, pace of changes, approach to testing, and mode of involvement alongside counts and timeframes; it then outlines what cannot be seen from these records and lists points to clarify during interviews in question form. `grift project` describes the project repository's workflow under the same rules, omitting individual-level figures and modes of involvement. `grift align` accompanies the alignment between requirements and records with points to clarify during interviews in question form. Statements and questions are selected from numbers using a published [decision table](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.0/docs/trait-profile.md), without using AI. Because they are not included in the JSON, what `grift verify` recalculates are the underlying numbers behind the text.

Statements and questions regarding an individual are output only when an identity claimed by the person with recorded consent is present. Otherwise, a single sentence stating the reason for omission is displayed. Statements are omitted when displaying multiple individuals together (`--all`, `--top`).

The method is called TEP (Technical Evidence Pipeline). It consists of four stages: reading git records, counting them according to set rules, appending denominators and reasons for uncounted items to the calculated values, and enabling anyone to recount them using the exact same procedure. Detailed documentation is available on the [TEP page](https://griftai.org/tep) on Grift's website.

The terminology used on this page and griftai.org corresponds to the terms written in CLI outputs as follows:

| Term on site | CLI term |
|---|---|
| Observed values | observed value (`kind: observed`; includes value, unit, and denominator) |
| Test co-change | test co-change |
| Corrective rework | corrective rework |
| Path retouch | path retouch |
| Code recency | survival (only when `--survival` is specified) |
| Repository context | context profile |
| Work surface, change rhythm, verification profile | surface_profile / change_rhythm / verification_profile |

Starting with 0.9.0, CLI Markdown outputs also refer to the four perspectives—categories of changes made (work surface), pace of changes (change rhythm), approach to testing (verification profile), and mode of involvement—using the same naming as griftai.org. JSON keys remain unchanged.

In 0.9.2, we made it possible to run via a Docker image built from the grift-cli repository without installing Python on the host. The repository to be inspected must have its full history fetched and passed to `/repo`. Working trees created with `git worktree` cannot be used.

`grift update` was changed to update only the running environment and display the version installed after updating. Other environments on the PATH are not used. `grift update --check` only reads information on the latest version from PyPI and does not perform updates. There are no automatic updates, nor does regular measurement command execution perform network communication to check versions.

`grift contribute` saves submission files locally after obtaining personal consent. It does not send them automatically. Because files created with the default `--door local` cannot be submitted to public endpoints, submission IDs, file names within PRs, and meta lines are not displayed; only the procedure to recreate them with `--door public-pr` is shown. When submitting publicly, use the submission ID, PR file name, and meta line displayed by the recreated execution, along with the URLs of the two submission paths. File contents will be public whether submitted via an open PR by the individual or an anonymized proxy PR.

- Repository: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- Distribution: PyPI "grift-cli" (`pipx install grift-cli`, Python 3.11+)
- License: MIT
- Release Notes: [github.com/Cor-Incorporated/grift-cli/releases](https://github.com/Cor-Incorporated/grift-cli/releases) (changes by version)

## Outcomes

On September 8, 2026, we released [v0.7.2](https://pypi.org/project/grift-cli/0.7.2/) on PyPI. Metrics were validated across 117 public repositories, and comparisons that were successfully distinguished as well as those not yet distinguishable are published on GitHub (measured internally; not audited by a third party).

On October 25, 2026, we cross-checked the website text against CLI outputs line by line. Because the multi-person list (`actor-index`) was ordered by commit count despite a note stating "not a ranking," we changed the ordering to lexicographical order of IDs in [0.8.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.8.0), released on October 26, 2026. Commit count values are retained. The background and the five acceptance criteria imposed on the 0.8 series are detailed in a [blog post](https://cor-jp.com/blog/grift-no-score-no-rank-in-code/).

In [0.9.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.0), released on October 27, 2026, we added the introductory statements and interview questions to the top of reports mentioned above. At the same time, we removed the "strength" of tendencies row and the "fit" of alignment row from the Markdown output. This is because comparing two reports could lead readers to perceive strong vs. weak individuals, or matching vs. unmatching individuals. We also fixed four locations where figures misrepresenting facts about individuals could be produced.

In [0.9.1](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.1), released on October 28, 2026, we fixed locations identified after 0.9.0 where figures misrepresenting facts about individuals or projects could be produced. There are no new commands, and the exclusion of scores, rankings, and type names remains unchanged. Due to a definition version change, reports and alignments saved under 0.9.0 can no longer be recalculated with `grift verify` in 0.9.1 (exceptions, such as project reports generated solely from requirements, are noted in the [migration notes](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.1/docs/migration-v091.md)).

In [0.9.2](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.2), released on October 31, 2026, the repository context section in the Markdown output of `grift report` was updated to display the first and last active years in the observed history, as well as the numerator and denominator for tag frequency. JSON values remain unchanged. Because the last active year is displayed even for individuals who are currently active, it does not indicate departure or resignation. Tag frequency is an annualized figure calculated as "tag count ÷ active period in days × 365.25," not the observed number of releases. Repositories with an active period of fewer than 20 days are not annualized; only the tag count and number of days are displayed.

There are no new commands, and the policy of not producing scores, rankings, or pass/fail decisions remains unchanged. There are also no changes altering analysis values, but because the definition version was bumped, reports and alignments saved under 0.9.1 can no longer be recalculated with `grift verify` in 0.9.2 (exceptions, such as project reports generated solely from requirements, are noted in the [migration notes](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.2/docs/migration-v092.md)).

Currently, we are preparing pilot deployments with staffing and SES firms to ground recommendation reasons in concrete evidence based on records run locally by the candidates themselves. We are also welcoming inquiries from hiring managers at product companies regarding pilot deployments to verify past work from records shared directly by candidates. We aim to begin offering the official version in 2027 based on the results of these pilot deployments. Grift is also introduced at [griftai.org](https://griftai.org).

The philosophy behind Grift is also covered in articles on [Qiita](https://qiita.com/terisuke/items/c6bb68b3af0db3d43bb1) and [note](https://note.com/cor_instrument/n/nd58ba0955317).
