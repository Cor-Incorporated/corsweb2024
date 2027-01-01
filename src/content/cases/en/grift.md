---
title: "How Grift helps interviewers ask about the work behind a résumé"
description: "See how engineers can choose Git records to share, how recruiters can discuss that work, and how to inquire about a company pilot."
category: "grift"
tags: ["Grift", "Open source", "CLI", "Git", "Recruitment", "Engineering staffing", "Hiring"]
publishedAt: 2026-06-30
updatedAt: 2027-01-01
summary: "Grift extracts verifiable facts (observed values) from Git history a candidate chooses to share. Recruiters and hiring teams can discuss specific changes and tests when recommending, hiring or assigning an engineer."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "07778dd0efeed87521800c54a6ee716fe6d22e3d2addd20d4ca7ca753b6de784"
translatedAt: "2027-01-01T11:08:37.959Z"
translationModel: "openai-gpt-6"
---

## The challenge

“Five years of Java” says little about the features someone changed or how they checked their work. What can a recruiter or staffing firm tell a client about why this engineer might be a good fit? In-house hiring teams also need specific examples to discuss with the candidate.

## Our approach

While building a tool for estimating development work, we began exploring change histories. We made the measurement component available as Grift CLI so engineers could run it on their own computers. We followed three principles.

- No scoring. Grift reports facts (observed values). People make the decisions. The tool produces no overall score, ranking or pass/fail verdict.
- Repeatable results. Measurement uses no generative AI. The same version, history and settings produce the same values.
- Routine measurement never uploads code or results automatically. The engineer chooses which records to share and with whom.

## Implementation

With uv installed, open the Git repository you want to review and run these commands in order.

```sh
uv tool install grift-cli
grift me
```

Once the engineer agrees to proceed in an interactive terminal, Grift shows about 15 lines of highlights. Options 1, 2 and 4 reuse the history already scanned. Option 3 computes contribution statistics separately.

| Option | What you can do |
|---|---|
| `[1]` | Review the evidence behind changes and topics to discuss with the engineer. |
| `[2]` | Choose how to view or save a project comparison. |
| `[3]` | Preview statistics and decide whether to contribute them. |
| `[4]` | Read the full report, typically around 45 lines, also available with `grift me --full`. |

Grift shows how often tests changed alongside production code and how many times tests changed separately. Some teams add tests in a later commit.

If the engineer shares these records, you can ask, “What bug were you trying to prevent when you added this test?” Ask about work the history leaves out, too. Use what you learn in the conversation to explain your recommendation.

Use `grift output --save` to save an 11-column comparison or `grift output --format csv --save` for a 24-column CSV file. Before sharing, you can mask names and select a disclosure level. With the original Git history, you can use `grift verify` to check the figures in a JSON report. Individual reports also require the identity file used to generate them.

Contributing statistics is optional. Run `grift contribute --dry-run` to preview percentages and counts grouped into ranges. The total numbers of contributors and commits remain exact. The preview checks for source code, file paths, email addresses, repository names or URLs, and author names. It sends nothing.

## Results

Grift CLI is [free under the MIT license](https://github.com/Cor-Incorporated/grift-cli). We tested it internally on 117 public repositories. These findings have not been independently audited.

We welcome inquiries about company pilots. A separate interface for sales and recruiting teams is in development, with a target launch in 2027. Pricing for that interface will be announced once finalized. Please contact us to discuss your needs in the meantime.

Use this table to match the terms on the site to the CLI output. The number of repeat edits (path retouch) alone cannot tell you the quality of the work.

| Website term | CLI term |
|---|---|
| Observed values | observed value |
| Test co-change | test co-change |
| Path retouch | path retouch |
| Code recency | survival |
| Repository context | context profile |
| Work surface | surface_profile |
| Change rhythm | change_rhythm |
| Verification profile | verification_profile |
