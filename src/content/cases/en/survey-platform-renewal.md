---
title: "An AI interviewer that follows each study’s research plan"
description: "We took over a chat prototype and gave researchers control over question order and when to ask a respondent for more detail."
category: "ai-contract"
tags: ["Survey research", "Conversational AI", "Project takeover"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "The AI could hold a conversation, but it sometimes strayed from the researcher’s plan. In about four months, we turned the prototype into a system for designing studies, conducting interviews and exporting responses in a table."
securityNote: "This is a project we worked on. We have agreed to keep the client and product names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "9abf406d26ec52b5380053d3849fe0dc6199f756e6d1e4edda8d7a21d08f0a63"
translatedAt: "2027-01-01T13:28:43.143Z"
translationModel: "openai-gpt-6"
---

## One answer, two very different follow-ups

Suppose someone tells you they use a product every morning. If you’re measuring frequency, you can move on. If you’re studying purchase decisions, you might want to know why they reach for that product on a busy morning.

Our client conducts research for other companies. Each study calls for a different line of questioning. Yet even when researchers changed the instructions in the dashboard, the AI sometimes kept asking the same kinds of questions.

## Researchers set the sequence and AI handles follow-ups

We took over development in November 2025. The prototype sent the conversation history and instructions to an AI model. The model’s reply determined where the interview went next.

We proposed tracking progress in the application. Researchers now specify the required questions and their order. The system keeps track of which ones each respondent has answered.

For questions that call for more detail, researchers specify what they need to learn before moving on. The AI checks earlier answers and asks about anything still missing.

## One row per interview

The original export put each question and answer on a separate row. Researchers sometimes had to read dozens of rows to follow a single interview.

On February 10, 2026, we changed the export at the research team’s request. Each interview now occupies one row, with questions and answers arranged in order across the columns. That makes it easier to compare respondents. We added automated tests for the export the same day.

## Fixing an interview that got stuck

On February 25, testers found that an interview could get stuck on a single topic. The next day, we added a check that detects repetition and moves the interview along. We also added a test that reproduces the problem.

By March, we had completed the system for running conversational surveys with a different interview plan for each study. We left the next developers release instructions and automated tests to check that interviews follow the plan.
