---
title: "Engineer Cafe Navigator — An OSS Project Supporting Reception with Multilingual Voice AI"
description: "Introducing our track record of developing a multilingual voice AI reception agent for Fukuoka City's Engineer Cafe using a multi-agent architecture and releasing it as OSS."
category: "ai-contract"
tags: ["Voice AI", "Multi-Agent", "RAG", "OSS", "Multilingual Support"]
publishedAt: 2026-07-02
updatedAt: 2026-10-23
summary: "We developed a multilingual voice AI agent that supports reception at Fukuoka City's Engineer Cafe using a multi-agent architecture, and released it as OSS under the ISC License."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "919e45d17fcb09829d8609ebe6ca300f7081caed88e0dacdae69c5ea3d8854b0"
translatedAt: "2026-12-06T11:40:38.484Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

Engineer Cafe in Fukuoka City welcomes a diverse range of visitors from Japan and abroad. Inquiries cover a broad spectrum—including opening hours, facilities, and event details—and assisting international visitors is a daily occurrence. While continuing to value staff members' thoughtful, one-on-one responses to each inquiry, the accumulated burden of assisting first-time visitors was growing, and there was a shared concern that visitors could not always quickly access the information they needed.

## Approach

From the outset, Cor. decided against an architecture that simply routes questions to a single LLM to return answers. Instead, we designed an architecture that divides specialized agents by role—such as guidance, business hours, events, and conversation memory—coordinated by a central routing agent. By avoiding a catch-all approach and creating a structure where the reasoning and decisions of each agent can be tracked, we believed we could progressively enhance both multilingual support and guidance accuracy. At the same time, with the aim of giving back to society the systems refined through real-world use, we decided to release the project as open-source software (OSS under the ISC license).

## Implementation

The frontend was built with Next.js 15, providing a kiosk-style UI featuring a 3D VRM character. The backend employs a multi-agent setup using a LangGraph Supervisor architecture, where specialized agents—covering routing, facility guidance, business hours, event information, and conversation memory—work in coordination. For the database, we adopted Supabase (PostgreSQL + pgvector), designing a multilingual RAG (Retrieval-Augmented Generation: a mechanism that enables AI to reference internal documents and resources) that allows Japanese knowledge bases to be queried directly in other languages. Google Cloud was utilized for speech recognition and speech synthesis. On the quality assurance side, we established evaluation gates using RAGAS (a framework for evaluating RAG response quality) and progressed development while maintaining ADRs (Architecture Decision Records). We also worked on the design of short-term and long-term conversation memory.

- Repository: [github.com/terisuke/engineer-cafe-navigator](https://github.com/terisuke/engineer-cafe-navigator)
- Stack: Next.js 15 + LangGraph Supervisor + Supabase (pgvector) + Google Cloud STT/TTS
- Quality Assurance: RAGAS-based evaluation gates, ADR-driven development

## Results

With Engineer Cafe Navigator, visitors can now ask about facility information, opening hours, and event details in multiple languages. The project scale stands at 182,368 lines of code, 1,506 commits, and 8 contributors (including official Engineer Cafe staff; measured via git as of June 2026), with Cor.'s contribution rate at 87.7% (measured via git). By releasing it as open source, we established a framework where improvements can continue alongside the community. Rather than stopping at simply getting something to work, we believe that building a production-grade architecture encompassing routing, retrieval, and evaluation has directly contributed to its current stable operation.
