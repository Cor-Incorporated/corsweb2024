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
translationSourceHash: "3346b1a4881c64d150c202f242fbc5a73c42988a2c8e06b8562694c07d69c57a"
translatedAt: "2027-01-01T12:36:51.521Z"
translationModel: "openai-gpt-6"
---

## What first-time visitors want to know

People come to Engineer Cafe in Fukuoka from Japan and abroad. First-time visitors may need directions while staff are busy helping someone else. We worked with staff to build a voice guide that visitors can use in their own language.

## Different questions need different sources

Where is the main hall? The building directory lists it on the first floor.

What’s on today? The answer changes from day to day, so the guide needs the schedule for that date.

## Asking a question at the kiosk

When a visitor speaks to the kiosk, the guide chooses a source based on the question. It checks the building directory for directions and the event schedule or calendar for activities.

An on-screen character reads the answer aloud. The guide can use the same Japanese sources to answer questions in other languages.

## Checking the answer

Staff can trace an answer back to its sources. For instance, they can compare an answer about an event with that day’s schedule.

The [Engineer Cafe Navigator source code](https://github.com/EngineerCafeJP/engineercafe-navigator) is available under the ISC license.
