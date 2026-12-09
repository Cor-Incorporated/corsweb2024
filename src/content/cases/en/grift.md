---
title: "Grift — An OSS Tool That Extracts Verifiable Facts from Git History"
description: "Our in-house product Grift extracts verifiable facts (observed values) rather than scores from an engineer's git history. We share the background and architecture behind pivoting from an estimation-assistance web app to an OSS CLI and recommendation support tool for staffing agencies and SES companies."
category: "grift"
tags: ["Grift", "OSS", "CLI", "git", "Staffing Agencies", "SES", "Hiring"]
publishedAt: 2026-06-30
updatedAt: 2026-10-31
summary: "Our in-house product Grift is a tool that extracts \"verifiable facts (observed values)\"—such as modified areas and testing practices—from git history shared by candidates themselves, establishing the rationale for recommendations, hiring, and staffing assignments. It does not assign scores or rankings. Because it does not use AI (LLMs) for measurement, anyone who runs it gets the exact same results, allowing recipients to verify the data. The CLI is released as open source software under the MIT License."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "2cf58f21514556b79a5d7c9f1396477fc070211c2c47c16e01a4c9ea007b2ff6"
translatedAt: "2026-12-08T13:31:31.864Z"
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

## The Challenge

Recruitment agencies and sales representatives at system engineering services (SES) firms need to explain *why* they recommend a candidate to a client company. Yet the materials at hand are almost entirely limited to resumes and impressions from interviews. Even when a resume says "5 years of Java," it does not convey the substance of the work: what kinds of changes the engineer made, or how they verified them along the way.

Meanwhile, "activity volume"—such as GitHub contribution graphs ("grass") or commit counts—has become easy to inflate using generative AI and autonomous agents. Sheer quantity can no longer serve as a reliable basis for a recommendation. On the other hand, collapsing everything into a single score obscures what was measured, over what period, and against what base population, turning it into a blunt screening tool. Both those making recommendations and those being recommended lacked materials that could be verified.

## Our Approach

Grift began in February 2026 as a web application designed to support cost estimation for contract development. While exploring what could substantiate an estimate, we realized that the most dependable evidence was the git history engineers had built over time. In August 2026, we carved out the measurement component as a command-line tool. In September, we discontinued the legacy web application and pivoted toward supporting recruitment agencies and SES sales representatives.

In our design, we established three commitments upfront:

- No scoring: Grift assigns no overall scores, rankings, or pass/fail determinations. It outputs facts (observed values), leaving judgment to humans. It does not assign tiers, and every numerical value is accompanied by both a numerator and a denominator.
- Identical results every time: Grift uses no AI (LLMs) for measurement. For the same repository and the same version, anyone running it gets the exact same figures.
- Sent nowhere: Grift runs entirely on the local machine. The individual decides whether to share the results and which repositories to include.

Alongside these, we established a seven-clause code of conduct—including "never read absence as negative," "never screen candidates using numbers alone," and "never measure others without their consent"—stipulating that usage violating these rules must not be referred to by the methodology's name (TEP: Technical Evidence Pipeline).

## Implementation

The Grift CLI extracts the following observations solely from git history:

- Attribution distinction: Differentiates whose work it was across 11 classifications, including the individual's original commits, work by others, bots, generated or vendor artifacts, and history inherited from upstream forks.
- Test co-change: The proportion of commits modifying production code that also modify tests within the same commit.
- Corrective rework and path retouch: The proportion of rework or re-engagement on recently touched files (recorded as tendencies, never used for pass/fail decisions).
- Repository context: Active working days, number of contributors and the top author's share of commits, the proportion of changes merged via reviews, and more.

`report-v2`, introduced in v0.6, adds layers that examine the shape of an individual engineer's work. All metrics include numerators and denominators and are not assessments of job roles or capabilities:

- Work surface (`surface_profile`): The number of changes across 11 domains: test, docs, CI/CD, platform, data, observability, frontend, backend, config, generated/vendor, and other.
- Change rhythm (`change_rhythm`): The number of days changes were submitted within the last 180 days, along with submission intervals (median and 90th percentile, percentage of follow-up submissions within 2 days, and percentage of gaps of 30 days or more). These do not represent working hours or motivation.
- Verification profile (`verification_profile`): The proportion of commits that touched tests, their types (unit, integration, e2e, contract, unknown), and the proportion of fix commits accompanied by tests.
- Four-dimensional role profile (`role_profile`): Composed solely of domain, work_type, time, and process_position, without collapsing them into a single job title. Output only when an identity with recorded consent is present.

Alignment against project requirements is likewise performed without assigning rankings. The project side declares the required domain, verification, rhythm, and inputs using `grift project`, and `grift align` aligns them against the candidate's observations across each axis. The alignment produces only five possible statuses—overlap, outside_declared_range, observed_zero, not_observed, and not_declared—without calculating overall scores, rankings, or pass/fail outcomes. When viewed at the team level with `--team`, Grift displays only the number of people meeting the requirements; it suppresses aggregation for fewer than three people to prevent identifying individuals.

When the sample size is under 20, Grift displays only counts rather than percentages. Anything that could not be observed is output not as "no track record," but as "not observed" with the underlying reason. `grift verify` recalculates a saved report under the same conditions and returns match, mismatch, or unverifiable, allowing the recipient to verify whether the report has been altered or contains discrepancies.

Starting in 0.9.0, a brief narrative summarizing the working approach visible from the record is placed at the top of the `grift actor` Markdown output. It describes the distribution of modified areas, pace of changes, testing approach, and involvement style—accompanied by counts and time spans—followed by what cannot be seen from the record and a list of questions to explore in an interview. `grift project` describes the project repository's workflow under the same conventions, without outputting individual-level figures or involvement styles. `grift align` supplements the alignment between requirements and records with interview questions. Narratives and questions are selected from the figures using a published [decision table](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.0/docs/trait-profile.md) without the use of AI. Because they are not included in the JSON, what can be verified with `grift verify` are the underlying figures themselves.

Narratives and questions about an individual are output only when an identity claimed by the person has recorded consent. Otherwise, a single sentence states the reason for omission. When outputting multiple people together (`--all`, `--top`), narratives are omitted.

The methodology is named TEP (Technical Evidence Pipeline). It consists of four stages: reading git records, counting them under defined rules, attaching denominators and reasons for uncounted items to the counted values, and enabling anyone to recount them following the exact same procedure. For a detailed explanation, visit the [TEP page](https://griftai.org/tep) on the Grift website.

The terminology used on this page and griftai.org corresponds to the terms written in CLI outputs as follows:

| Term on Website | CLI Term |
|---|---|
| Observed values | observed value (`kind: observed`; includes value, unit, and denominator) |
| Test co-change | test co-change |
| Corrective rework | corrective rework |
| Path retouch | path retouch |
| Code recency | survival (only when `--survival` is specified) |
| Repository context | context profile |
| Work surface, change rhythm, verification profile | surface_profile / change_rhythm / verification_profile |

Starting in 0.9.0, the CLI's Markdown also labels the four aspects—modified areas (work surface), pace of changes (change rhythm), testing approach (verification profile), and involvement style—using the same names as griftai.org. The JSON keys remain unchanged.

In 0.9.2, we enabled execution via a Docker image built from the grift-cli repository, without requiring Python on the host machine. The target repository must have its entire history fetched and passed to `/repo`. Working trees created with `git worktree` cannot be used.

`grift update` has been modified to update only the currently running environment and display the version installed after the update. It does not use other environments found in PATH. `grift update --check` only reads information on the latest version from PyPI and does not perform updates. There are no automated updates or network calls to check versions during routine measurement commands.

`grift contribute` saves the submission file locally after obtaining the individual's consent. It is not transmitted automatically. Files generated with the default `--door local` cannot be submitted to the public inbox; therefore, the submission ID, the file name within the PR, and the meta line are not displayed, and only the instructions for regenerating via `--door public-pr` are shown. When submitting publicly, users use the submission ID, the file name within the PR, the meta line displayed by the regenerated execution, and the URLs for the two submission paths. File contents are made public whether submitted via an open PR by the individual or via an anonymized proxy PR.

- Repository: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- Distribution: PyPI "grift-cli" (`pipx install grift-cli`, Python 3.11+)
- License: MIT
- Release Notes: [github.com/Cor-Incorporated/grift-cli/releases](https://github.com/Cor-Incorporated/grift-cli/releases) (changelog per version)

## Achievements

On September 8, 2026, we released [v0.7.2](https://pypi.org/project/grift-cli/0.7.2/) on PyPI. The metrics were validated across 117 public repositories, and both the comparisons that could be distinguished and those that could not yet be distinguished are published on GitHub (internal measurements; not audited by a third party).

On October 25, 2026, we compared the website's wording against the CLI's output line by line. Because the multi-person list (`actor-index`) was ordered by descending commit count despite a note stating "not a ranking," we changed the ordering to lexicographical order by ID in [0.8.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.8.0), released on October 26, 2026. Commit count values are retained. The background and the five acceptance criteria imposed on the 0.8 series are detailed in our [blog post](https://cor-jp.com/blog/grift-no-score-no-rank-in-code/).

In [0.9.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.0), released on October 27, 2026, we added the introductory narrative and interview questions described above to reports. At the same time, we removed the "strength" of tendencies row and the "fit" of alignments row from the Markdown output, as placing two reports side by side could be misread as indicating strong vs. weak or suitable vs. unsuitable candidates. We also corrected four areas that could yield factually incorrect numbers regarding individuals.

In [0.9.1](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.1), released on October 28, 2026, we fixed areas discovered after 0.9.0 that could yield factually incorrect numbers regarding individuals or projects. There are no new commands, and our policy of not outputting scores, rankings, or personality types remains unchanged. Due to a definition version change, reports and alignments saved under 0.9.0 can no longer be verified with `grift verify` in 0.9.1 (exceptions, such as project reports generated solely from requirements, are listed in the [migration notes](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.1/docs/migration-v091.md)).

In [0.9.2](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.2), released on October 31, 2026, we updated the repository context section of `grift report` Markdown to display the first and last active years in the observed history, along with the numerator and denominator for tag frequency. The JSON values remain unchanged. Because the last active year is displayed even for individuals who are currently active, it does not indicate departure or resignation. Tag frequency is an annualized figure calculated as "tag count ÷ active period in days × 365.25," not the observed number of releases. For repositories with an active period under 20 days, the value is not annualized, and only the tag count and number of days are displayed.

There are no new commands, and our policy of not outputting scores, rankings, or pass/fail results remains unchanged. There are also no changes that alter analysis values; however, because the definition version was incremented, reports and alignments saved under 0.9.1 can no longer be verified with `grift verify` in 0.9.2 (exceptions, such as project reports generated solely from requirements, are listed in the [migration notes](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.2/docs/migration-v092.md)).

We are currently preparing pilot deployments with recruitment agencies and SES firms to ground recommendation rationales in records run locally by candidates themselves. We also welcome inquiries from hiring managers at in-house development companies interested in pilot deployments to verify the nature of past work from records shared by candidates. Following the results of these pilot deployments, we aim to launch the official release in 2027. Pricing for the official release will be announced once finalized (available via individual consultation at this time). Grift is also introduced at [griftai.org](https://griftai.org).

The philosophy behind Grift is also featured in articles on [Qiita](https://qiita.com/terisuke/items/c6bb68b3af0db3d43bb1) and [note](https://note.com/cor_instrument/n/nd58ba0955317).
