---
title: "从git历史记录中提取可核实事实的“Grift CLI”现已作为OSS发布"
description: "我们已将自研产品Grift的命令行工具“Grift CLI”作为基于MIT许可的OSS在PyPI和GitHub上发布。不进行打分或排名，无论由谁运行，都会得出相同的结果。"
publishedAt: 2026-10-20
category: "update"
tags: ["Grift", "OSS", "产品"]
source: "Grift"
isDraft: false
featured: true
lang: "zh"
translationSourceHash: "9c2b2b110c98040fbc700d3fa78c30164cc3228053eb7814be57582857e44e61"
translatedAt: "2026-12-06T11:44:39.994Z"
translationModel: "gemini-3.8-flash"
---

## Grift CLI 的发布

Cor.株式会社已将旗下产品“Grift”的命令行工具“Grift CLI”作为 MIT 许可证的开源软件（OSS）发布。2026年9月8日已在 PyPI 上发布了 v0.7.2。

Grift CLI 是一款从工程师的 git 历史记录中提取“可确认的事实（检查值）”的工具。

## 3项承诺

- 不进行打分：不给出综合评分、排名或合格与否的判定。数值必然附带分子和分母
- 每次结果一致：测量不使用 AI（LLM），因此对于相同的代码仓库和相同版本，无论谁运行都会得出相同的数值。保存的报告可以通过 `grift verify` 重新计算以进行核验
- 不向任何地方发送数据：仅在本地电脑上运行。是否共享由本人决定

## 使用方法

在 Python 3.11 或更高版本的环境下，可以通过以下命令开始使用。

```bash
pipx install grift-cli
cd your-repo
grift report
grift verify
```

- GitHub: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- PyPI: [pypi.org/project/grift-cli](https://pypi.org/project/grift-cli/)

## 方针的变更

Grift 最初于2026年2月作为支持外包开发报价的 Web 应用推出。2026年8月将测量部分独立为 CLI，并在9月终止了旧版 Web 应用的提供。此前介绍过的 Team Beta 等方案已于2026年10月撤回。

目前，我们正在接受试运行引入的咨询，用于人才中介公司及 SES（系统工程服务）销售附带依据传达推荐理由，或是自研企业的招聘负责人从候选人本人分享的记录中确认其以往的工作内容。详情请参阅 [Grift 的案例页面](/works/grift)。
