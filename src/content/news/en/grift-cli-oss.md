---
title: "We Have Released \"Grift CLI\" as OSS to Extract Verifiable Facts from Git History"
description: "We have released \"Grift CLI,\" the command-line tool for our in-house product Grift, as MIT-licensed OSS on PyPI and GitHub. It does not assign scores or rankings, and it yields the same results regardless of who runs it."
publishedAt: 2026-10-20
category: "update"
tags: ["Grift", "OSS", "Product"]
source: "Grift"
isDraft: false
featured: true
lang: "en"
translationSourceHash: "9c2b2b110c98040fbc700d3fa78c30164cc3228053eb7814be57582857e44e61"
translatedAt: "2026-12-06T11:44:21.903Z"
translationModel: "gemini-3.8-flash"
---

## Release of Grift CLI

Cor.Inc. has released "Grift CLI", the command-line tool for its proprietary product "Grift", as open-source software under the MIT License. On September 8, 2026, v0.7.2 was released on PyPI.

Grift CLI is a tool that extracts "verifiable facts (observed values)" from an engineer's git history.

## Three Commitments

- No scoring: It does not output composite scores, rankings, or pass/fail judgments. Numbers always come with a numerator and a denominator.
- Identical results every time: Because AI (LLMs) is not used for measurement, anyone running it on the same repository with the same version will get identical numbers. Saved reports can be recalculated and verified using `grift verify`.
- Sent nowhere: It runs entirely on your local PC. Whether to share it is entirely up to you.

## How to Use

In an environment with Python 3.11 or higher, you can get started with the following command:

```bash
pipx install grift-cli
cd your-repo
grift report
grift verify
```

- GitHub: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- PyPI: [pypi.org/project/grift-cli](https://pypi.org/project/grift-cli/)

## Change of Direction

Grift began in February 2026 as a web application supporting estimates for contract development. In August 2026, the measurement component was separated into a CLI, and the previous web application was discontinued in September. Plans previously announced, such as Team Beta, were withdrawn in October 2026.

Currently, we are accepting inquiries for pilot implementations—helping recruiters and SES sales representatives convey recommendations backed by clear evidence, or helping hiring managers at in-house development companies verify what kind of work a candidate has done using records shared by the candidate themselves. For details, please visit the [Grift Case Studies page](/works/grift).
