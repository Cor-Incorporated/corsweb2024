---
title: "Engineer Cafe Navigator — 以多语言语音AI支持前台接待的OSS实践成果"
description: "介绍为福冈市工程师咖啡厅（Engineer Cafe）打造的多语言语音AI前台接待代理，采用多智能体架构开发，并作为OSS开源发布的实践成果。"
category: "ai-contract"
tags: ["语音AI", "多智能体", "RAG", "OSS", "多语言支持"]
publishedAt: 2026-07-02
updatedAt: 2026-10-23
summary: "采用多智能体架构开发了支持福冈市工程师咖啡厅（Engineer Cafe）前台接待的多语言语音AI代理，并已作为ISC许可证的OSS开源发布。"
isDraft: false
featured: true
lang: "zh"
translationSourceHash: "919e45d17fcb09829d8609ebe6ca300f7081caed88e0dacdae69c5ea3d8854b0"
translatedAt: "2026-12-06T11:41:33.084Z"
translationModel: "gemini-3.8-flash"
---

## 课题

福冈市的Engineer Cafe吸引了来自日本国内外的各类访客。关于开馆时间、设施以及活动信息等咨询范围广泛，应对海外访客也是日常工作之一。在工作人员希望能认真对待并细致解答每一项咨询的同时，接待新访客所带来的负担不断累积，也暴露出访客自身无法立即获取所需信息的课题。

## 方案

Cor.从一开始就决定，不采用将提问直接抛给单一LLM并由其返回答案的结构。我们采用了将导览、营业时间、活动、对话记忆等不同职责拆分为专门的Agent，并设置一个统筹路由角色的架构设计。通过不全盘推给单一模型，而是采用能够追踪哪个Agent做出了何种判断的架构，我们认为这样能够不断提升多语言支持能力以及导览的准确性。同时，为了将实际应用中打磨出的机制回馈社会，我们也确立了将其作为OSS（ISC许可证）公开的方针。

## 实现

前端采用Next.js 15构建，配备了基于3D VRM角色的Kiosk型UI。后端采用基于LangGraph Supervisor架构的多Agent系统，由路由、设施导览、营业时间、活动导览、对话记忆等专业Agent群相互协作。数据库采用了Supabase（PostgreSQL + pgvector），设计了即使是其他语言的提问也能直接利用日语知识库的多语言RAG（让AI参考企业内部文档等资料的机制）。语音识别与语音合成采用了Google Cloud。在质量保障方面，设立了基于RAGAS（RAG回答质量评估框架）的评估关卡，并在开发过程中持续记录ADR（架构设计决策记录）。同时，我们还着手进行了短期与长期对话记忆的设计。

- 仓库: [github.com/terisuke/engineer-cafe-navigator](https://github.com/terisuke/engineer-cafe-navigator)
- 架构: Next.js 15 + LangGraph Supervisor + Supabase(pgvector) + Google Cloud STT/TTS
- 质量保障: 基于RAGAS的评估关卡、ADR驱动开发

## 成果

借助Engineer Cafe Navigator，访客现在能够以多种语言咨询设施导览、营业时间以及活动信息。项目规模达到182,368行代码、1,506次提交、8名贡献者（包含Engineer Cafe官方工作人员，基于git实际测算・截至2026年6月），其中Cor.的贡献率为87.7%（基于git实际测算）。通过作为OSS公开，形成了包括社区在内能够持续进行改进的机制。我们认为，没有止步于“先做个能跑的东西”，而是打造了包含路由、检索及评估在内的生产级架构，才促成了如今稳定的运行表现。
