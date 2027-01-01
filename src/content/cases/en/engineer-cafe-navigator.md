---
title: "Helping visitors ask questions in their own language at Fukuoka’s Engineer Cafe"
description: "Engineer Cafe Navigator uses Japanese source material to answer questions in multiple languages. We released the code under an open-source license."
category: "ai-contract"
tags: ["Voice AI", "Multi-agent systems", "RAG", "Open source", "Multilingual support"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "First-time visitors need to know which facilities they can use and what’s on today. Cor. built a voice guide for the front desk at Engineer Cafe in Fukuoka, Japan."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "1b0053db8b342208c70760694f1fb312c5bed9b4fcb90ecd26a1342c8b5263f2"
translatedAt: "2027-01-01T07:20:30.841Z"
translationModel: "openai-gpt-6"
---

## The challenge

Visitors from Japan and abroad ask about opening hours, equipment and events. When staff fielded each question individually, newcomers sometimes had to wait for basic information.

## Our approach

A question about opening hours draws on different information from one about an event. We assigned a specialist agent to each topic and built a router to direct questions.

## Implementation

When a visitor speaks to the kiosk, the system finds relevant information in Japanese sources. An on-screen character answers aloud. The same source material works for questions in other languages.

We used Google Cloud for speech recognition and synthesis, and LangGraph for routing. We can trace which sources the system used and check the quality of its responses.

## Results

Visitors can now ask about facilities and events in several languages. The [Engineer Cafe Navigator source code](https://github.com/terisuke/engineer-cafe-navigator) is available under the ISC license.

As of June 2026, the Git history showed 1,506 commits from eight contributors, including facility staff. Cor. accounted for 87.7% of code contributions.
