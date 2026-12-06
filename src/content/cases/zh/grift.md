---
title: "Grift — 从git提交历史中提取可验证事实的开源软件（OSS）"
description: "Grift是我们的自研产品，可从工程师的git历史记录中提取可验证的事实（检查值）而非打分。本文介绍了其从估算支持Web应用转向开源CLI以及面向人才中介与SES的推荐支持工具的演变历程与架构设计。"
category: "grift"
tags: ["Grift", "OSS", "CLI", "git", "人才中介", "SES", "招聘"]
publishedAt: 2026-06-30
updatedAt: 2026-10-31
summary: "Grift是一款能从工程师的git历史记录中提取“可验证事实”的自研产品。它不进行打分或排名。由于在度量时不使用AI（LLM），任何人运行都能得到相同的结果，接收方也能进行复核验算。CLI工具基于MIT许可证作为OSS开源发布。"
isDraft: false
featured: true
lang: "zh"
translationSourceHash: "92d26c78e71f85ffc2d99e813ff8a5bfbf74831b58fad124e71123235dc972f6"
translatedAt: "2026-12-06T11:42:10.013Z"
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

## 课题

猎头公司和SES（系统工程服务）公司的销售人员在向企业推荐候选人时，需要解释“为什么推荐这位人选”。然而手头掌握的材料，几乎仅限于简历以及面试时留下的印象。即便上面写着“Java 5年”，但具体做过怎样的变更、又是如何一边验证一边推进的，其实际工作内容完全无法传达出来。

另一方面，像GitHub的绿墙或提交次数这类“活动量”，如今利用生成式AI或智能体很容易就能大幅增加。数量的多少已经很难再作为推荐的依据。而如果将其归结为一个单一的分数，到底测的是什么、在什么时间段内测的、基数是多少等信息都会随之消失，进而沦为单纯筛选淘汰的工具。无论是推荐方还是被推荐方，都缺乏“可供核实的材料”。

## 方案

Grift最初于2026年2月启动，当时是一款用于辅助外包开发报价的Web应用。在寻找报价依据的过程中，团队意识到最确凿的材料就是工程师一路积累下来的git历史记录本身，因此在2026年8月将测量部分剥离为命令行工具。9月停止了旧版Web应用的提供，将方向转为支持猎头公司及SES公司的销售人员。

在设计上，我们预先确立了三项约定：

- 不评定分数：给出的是检查值，做判断的是人。不输出综合评分、排名、合格与否及等级，数值必定附带分子与分母
- 每次结果一致：测量中不使用AI（LLM）。在相同的代码仓库、相同的版本下，无论由谁运行，得出的数值都完全相同
- 不上传任何地方：仅在本地电脑上运行。是否共享、公开哪些代码仓库，均由本人决定

与此同时，我们还制定了“不将未出现视为负面评价”、“不单纯依据数值进行淘汰”、“未经本人同意不对他人进行测量”等7条使用规范，并规定未遵守这些规范的使用方式不得冠以该方法论的名称（TEP: Technical Evidence Pipeline）。

## 实现

Grift CLI仅从git历史记录中提取如下观测数据：

- 归属区分：通过本人的独立提交、他人的工作、bot、生成/供应商产出物、沿袭自fork源的历史等11个类别，区分到底是谁的工作
- 测试伴随修改率：在变更生产代码的同一提交中，同时变更测试代码的比例
- 返工率・修缮重触：近期修改过文件的返工或再触碰比例（仅作为倾向记录，不用于判定合格与否）
- 代码仓库上下文：实际工作天数、参与人数及最多提交者的占比、经由审查的比例等

在v0.6加入的`report-v2`中，增加了审视单个工程师工作形态的层级。各项指标均带有分子与分母，并非对职能或能力的判定。

- 工作领域（`surface_profile`）：分为test / docs / CI/CD / platform / data / observability / frontend / backend / config / 生成与供应商 / 其他等11个类别，展示各领域的变更分别有多少件
- 变更节奏（`change_rhythm`）：近180天内提交变更的天数，以及提交的间隔（中位数与90百分位数、2天内连续提交的比例、间隔30天以上的比例）。这并非劳动时间或工作意愿
- 验证形态（`verification_profile`）：修改了测试的提交比例及其类型（unit / integration / e2e / contract / 未知），fix提交中附带测试的比例
- 角色的4个维度（`role_profile`）：仅包含domain / work_type / time / process_position这4个维度，不折叠为单一职能。仅在存在记录了本人同意的identity时才会输出

与项目需求的对照比对，也以不排定名次的方式进行。项目方通过`grift project`声明所需的领域、验证、节奏与输入，`grift align`将候选人的观测数据按维度并列呈现。排列仅分为重叠（overlap）、超出范围（outside_declared_range）、0件（observed_zero）、未观测到（not_observed）、无要求（not_declared）这5种情况，不计算综合得分、排名或合格与否。通过`--team`按团队单位查看时，仅输出满足要求的人数，不满3人时因能确定具体个人而不作统计。

当基数小于20时，不显示比率而仅展示件数；未能观测到的内容，不显示为“无业绩”，而是作为带有原因的“未观测到”输出。`grift verify`会按照相同条件重新计算已保存的报告，并返回一致、不一致或无法验证，以便接收方核对是否存在篡改或出入。

从0.9.0开始，会在`grift actor`的Markdown开头用短句写明从记录中呈现出的工作推进方式。围绕变更部位的分类、变更的步调、添加测试的方式、参与方式，附带件数与时间段进行叙述，接着写明从该记录中看不出的内容，并以问题的形式列出希望在面谈中核实的事项。`grift project`按照相同的规则叙述项目代码仓库的推进方式，不输出具体个人的数字与参与方式。`grift align`在要求与记录的并列对照中，附带以问题形式呈现的、希望在面谈中核实的事项。文句与问题均根据公开的[决策表](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.0/docs/trait-profile.md)由数字选定，不使用AI。由于不计入JSON，因此可通过`grift verify`进行核算的，是作为文句生成来源的数字部分。

关于个人的文句与问题，仅在采用本人声明的ID且具有同意记录时才会输出。除此以外的情况，会用一句话写明未予输出的原因。集中输出多人时（`--all`、`--top`），不输出文句。

该方法论的名称为TEP（Technical Evidence Pipeline，技术证据提取链路）。它由4个阶段组成：读取git记录、按固定规则计数、为计数值附带分母及无法计数的内容的原因、确保任何人都能按相同步骤重新计数。详细说明请参阅Grift网站的[TEP页面](https://griftai.org/tep)。

本页面及griftai.org使用的表述，与CLI在输出中所书写的用语对应如下：

| 网站表述 | CLI用语 |
|---|---|
| 检查值 | observed value（`kind: observed`。附带数值、单位与分母） |
| 测试伴随修改率 | test co-change |
| 返工率 | corrective rework |
| 修缮重触 | path retouch |
| Code recency | survival（仅在指定了`--survival`时） |
| 代码仓库上下文 | context profile |
| 工作领域・变更节奏・验证形态 | surface_profile / change_rhythm / verification_profile |

从0.9.0开始，CLI的Markdown也将变更部位的分类（工作领域）、变更的步调（变更节奏）、添加测试的方式（验证形态）、参与方式这4个视角，采用与griftai.org相同的称谓进行书写。JSON的键保持不变。

在0.9.2中，支持了无需在宿主机上安装Python，直接使用由grift-cli代码仓库构建的Docker镜像来运行。希望读取的代码仓库需获取全部历史记录，并传递给`/repo`。通过`git worktree`创建的工作树无法使用。

`grift update`已变更为仅更新当前正在运行的环境，并在更新后显示已安装的版本。不使用PATH中的其他环境。`grift update --check`仅读取PyPI的最新版本信息，不进行更新。不存在自动更新以及日常测量命令为了确认版本而发起的网络通信。

`grift contribute`会在获得本人同意后将提交用文件保存在本地。不会自动发送。使用默认的`--door local`创建的文件无法提交至公开受理入口，因此不显示提交ID、PR内的文件名和meta行，仅显示通过`--door public-pr`重新创建的步骤。公开提交时，使用重新创建的运行所显示的提交ID、PR内的文件名和meta行，以及两个提交途径的URL。无论是本人发起的公开PR，还是隐匿身份的代理PR，文件内容都会被公开。

- 代码仓库: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- 分发方式: PyPI “grift-cli”（`pipx install grift-cli`，Python 3.11以上）
- 许可证: MIT
- 发版说明: [github.com/Cor-Incorporated/grift-cli/releases](https://github.com/Cor-Incorporated/grift-cli/releases)（各版本的变更点）

## 成果

2026年9月8日，在PyPI上发布了[v0.7.2](https://pypi.org/project/grift-cli/0.7.2/)。指标在公开的117个代码仓库中进行了验证，能够区分的对比和尚未能够区分的对比均已在GitHub上公开（为公司内部测定，未接受第三方审计）。

2026年10月25日，我们对网站文案与CLI的输出逐行进行了核对。由于多人员列表（`actor-index`）在批注中虽然写着“并非排名”，但却按提交次数由多到少进行了排列，因此在2026年10月26日发布的[0.8.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.8.0)中，将排列顺序调整为了ID的字典顺序。提交次数的数值予以保留。相关经过以及对0.8版本系列设定的5项验收条件已记录在[博客文章](https://cor-jp.com/blog/grift-no-score-no-rank-in-code/)中。

在2026年10月27日发布的[0.9.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.0)中，添加了上文所述的报告开头的文句及面谈问题。与此同时，从Markdown中移除了倾向的“强度”行以及对照比对的“适合方向”行。这是因为两份报告并排阅读时，容易被解读为较强的人/较弱的人、适合的人/不适合的人。此外，还修正了关于个人可能会输出与事实不符的数值的4处问题。

在2026年10月28日发布的[0.9.1](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.1)中，修正了0.9.0发布后发现的、关于个人或项目可能会输出与事实不符的数值的问题。没有新增命令，不输出分数、排名和类型名称这一点也保持不变。由于定义版本发生了变更，使用0.9.0保存的报告与对照比对，将无法在0.9.1的`grift verify`中进行核算（仅由要求生成的项目报告等例外情况，请参阅[迁移注意事项](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.1/docs/migration-v091.md)）。

在2026年10月31日发布的[0.9.2](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.2)中，`grift report`的Markdown中的代码仓库上下文栏目，已变更为显示所观测历史中首次活动的年份、最后活动的年份，以及标签频率的分子和分母。JSON中的数值保持不变。由于至今仍保持活跃的人也会显示最后活动年份，因此这并不代表脱离或离职。标签频率为“标签数 ÷ 活动期间天数 × 365.25”的年换算值，并非观测到的实际发布次数。对于活动期间不足20天的代码仓库，不作年换算，仅显示标签数量和天数。

没有新增命令，不输出分数、排名和合格与否这一点也保持不变。虽然没有更改分析数值的修正，但由于上调了定义版本，使用0.9.1保存的报告与对照比对，将无法在0.9.2的`grift verify`中进行核算（仅由要求生成的项目报告等例外情况，请参阅[迁移注意事项](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.2/docs/migration-v092.md)）。

目前，我们正在与各家猎头公司及SES企业推进试导入的准备工作，旨在依据候选人本人在本地电脑上运行的记录，让推荐理由更加具体充实。我们也面向自研企业的招聘负责人，就如何通过候选人本人共享的记录来核实其过往工作内容，开展试导入咨询。关于正式版，我们计划结合试导入的结果，争取在2027年开始提供。Grift在 [griftai.org](https://griftai.org) 上也有介绍。

关于Grift的设计理念，在[Qiita](https://qiita.com/terisuke/items/c6bb68b3af0db3d43bb1) 与 [note](https://note.com/cor_instrument/n/nd58ba0955317) 的文章中也有详细介绍。
