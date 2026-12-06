---
title: "Engineer Cafe Navigator — 다국어 음성 AI로 안내를 지원하는 OSS 실적"
description: "후쿠오카시 엔지니어 카페를 위한 다국어 음성 AI 안내 에이전트를 멀티 에이전트 구성으로 개발하여 OSS로 공개한 실적을 소개합니다."
category: "ai-contract"
tags: ["음성 AI", "멀티 에이전트", "RAG", "OSS", "다국어 대응"]
publishedAt: 2026-07-02
updatedAt: 2026-10-23
summary: "후쿠오카시 엔지니어 카페의 안내를 지원하는 다국어 음성 AI 에이전트를 멀티 에이전트 구성으로 개발하여 ISC 라이선스의 OSS로 공개하고 있습니다."
isDraft: false
featured: true
lang: "ko"
translationSourceHash: "919e45d17fcb09829d8609ebe6ca300f7081caed88e0dacdae69c5ea3d8854b0"
translatedAt: "2026-12-06T11:42:34.003Z"
translationModel: "gemini-3.8-flash"
---

## 과제

후쿠오카시의 엔지니어 카페(Engineer Cafe)에는 국내외에서 다양한 방문객이 찾아옵니다. 개관 시간이나 시설, 이벤트 정보와 같은 문의는 광범위하며, 해외 방문객에 대한 대응도 일상적으로 발생합니다. 스태프가 한 건씩 정성껏 응대하는 것도 중요하지만, 신규 방문객 대응에 따른 부담이 누적되면서 이용자가 원하는 정보에 즉시 도달하지 못한다는 과제가 있었습니다.

## 접근 방식

Cor.는 처음에 단일 LLM에 질문을 그대로 던져 답변을 반환하는 구조로는 만들지 않기로 결정했습니다. 안내, 영업시간, 이벤트, 대화 기억과 같은 역할별로 전문 에이전트를 나누고, 이를 총괄하는 라우팅 역할을 두는 설계입니다. 답변을 전적으로 일임하지 않고, 어떤 에이전트가 어떻게 판단했는지를 추적할 수 있는 구조로 만듦으로써 다국어 대응과 안내의 정확성을 높여갈 수 있다고 판단했습니다. 아울러 실제 이용을 통해 다듬은 시스템을 사회에 환원한다는 의미를 담아, OSS(ISC 라이선스)로 공개하는 방침을 세웠습니다.

## 구현

프론트엔드는 Next.js 15로 구축하고, 3D VRM 캐릭터를 활용한 키오스크형 UI를 마련했습니다. 백엔드는 LangGraph Supervisor 구성의 멀티 에이전트로, 라우팅·시설 안내·영업시간·이벤트 안내·대화 기억 등의 전문 에이전트 그룹이 연계됩니다. 데이터베이스에는 Supabase(PostgreSQL + pgvector)를 채택하여, 일본어 지식 베이스를 다른 언어의 질문에도 그대로 활용할 수 있는 다국어 RAG(사내 문서 등을 AI가 참조하도록 하는 체계) 구조로 설계했습니다. 음성 인식 및 음성 합성에는 Google Cloud를 활용하고 있습니다. 품질 측면에서는 RAGAS(RAG 답변 품질 평가 프레임워크)를 통한 평가 게이트를 마련하고, ADR(아키텍처 결정 기록)을 남기면서 개발을 진행했습니다. 단기 및 장기 대화 메모리 설계에도 집중했습니다.

- 저장소: [github.com/terisuke/engineer-cafe-navigator](https://github.com/terisuke/engineer-cafe-navigator)
- 구성: Next.js 15 + LangGraph Supervisor + Supabase(pgvector) + Google Cloud STT/TTS
- 품질 보증: RAGAS 기반 평가 게이트, ADR 주도 개발

## 성과

Engineer Cafe Navigator를 통해 방문객은 다국어로 시설 안내와 영업시간, 이벤트 정보를 문의할 수 있게 되었습니다. 규모는 182,368행, 1,506커밋, 기여자 8명(엔지니어 카페 공식 스태프 포함, git 실측·2026년 6월 기준)이며, 그중 Cor.의 기여율은 87.7%(git 실측)입니다. OSS로 공개함으로써 커뮤니티를 포함해 지속적으로 개선되는 체제를 갖추었습니다. 단순히 동작하는 결과물을 만드는 데서 그치지 않고, 라우팅·검색·평가까지 포함한 프로덕션 구성으로 구축한 점이 현재의 안정적인 운영으로 이어지고 있다고 생각합니다.
