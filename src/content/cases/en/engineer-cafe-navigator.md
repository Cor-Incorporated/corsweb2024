---
title: "Helping visitors ask questions in their own language at Fukuoka’s Engineer Cafe"
description: "Engineer Cafe Navigator uses Japanese source material to answer questions in multiple languages. We released the code under an open-source license."
category: "ai-contract"
tags: ["Voice AI", "Multi-agent systems", "RAG", "Open source", "Multilingual support"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "First-time visitors can ask about opening hours and events in their own language. We worked with the facility’s staff to build a voice guide that answers questions in several languages using information written in Japanese."
isDraft: false
featured: true
lang: "en"
translationSourceHash: "b3b8a63f9d5d6eabc66bae8281ce3475af9a348c9815a8531f765b2cc658dbd5"
translatedAt: "2027-01-01T11:46:33.286Z"
translationModel: "openai-gpt-6"
---

## What first-time visitors want to know

People visit Engineer Cafe in Fukuoka from Japan and abroad. While staff responded to questions about opening hours, equipment and events one at a time, newcomers sometimes had to wait for basic information.

## Different questions need different sources

A question about opening hours calls for different information than one about today’s events. We built a system that selects the relevant source material for each question.

## How visitors use the kiosk

When a visitor speaks to the kiosk, an on-screen character answers aloud. The same sources work for questions in other languages.

We used Google Cloud to recognize and read out speech, and LangGraph to route questions. We can trace each answer back to its sources to check its accuracy.

## More languages at the front desk

Visitors can now ask about facilities and events in several languages. We released the [Engineer Cafe Navigator source code](https://github.com/terisuke/engineer-cafe-navigator) under the ISC license.

As of June 2026, eight people had contributed, including facility staff. The development history in Git showed 1,506 recorded changes, or commits. Our team accounted for 87.7% of code contributions.
