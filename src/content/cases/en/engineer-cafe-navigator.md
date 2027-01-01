---
title: "Helping visitors ask questions in their own language at Fukuoka’s Engineer Cafe"
description: "Engineer Cafe Navigator uses Japanese source material to answer questions in multiple languages. We released the code under an open-source license."
category: "ai-contract"
tags: ["Voice AI", "Multi-agent systems", "RAG", "Open source", "Multilingual support"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "Visitors come to Engineer Cafe in Fukuoka from Japan and abroad. Working with the facility’s staff, we built a voice guide that answers questions in several languages using information written in Japanese."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "33591cd3cf9e89066a185bbcfaaf9728a5c5869e332028c257206dbe5ab54e88"
translatedAt: "2027-01-01T11:11:24.922Z"
translationModel: "openai-gpt-6"
---

## The challenge

Visitors from Japan and abroad ask about opening hours, equipment and events. When staff fielded each question individually, newcomers sometimes had to wait for basic information.

## Our approach

A question about opening hours calls for different information than one about today’s events. We built a system that selects the relevant source material for each question.

## Implementation

When a visitor speaks to the kiosk, the system finds relevant information in Japanese sources. An on-screen character answers aloud. The same source material works for questions in other languages.

We used Google Cloud for speech recognition and synthesis, and LangGraph for routing. We can trace which sources the system used and check the quality of its responses.

## Results

Visitors can now ask about facilities and events in several languages. The [Engineer Cafe Navigator source code](https://github.com/terisuke/engineer-cafe-navigator) is available under the ISC license.

As of June 2026, the Git history showed 1,506 commits from eight contributors, including facility staff. We accounted for 87.7% of code contributions.
