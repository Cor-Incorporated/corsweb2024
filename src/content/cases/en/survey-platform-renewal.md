---
title: "An AI survey that gets back on track after a detour"
description: "In about four months, we took a chat prototype through to a system for planning interviews and comparing responses in a table."
category: "ai-contract"
tags: ["Survey research", "Conversational AI", "Project takeover"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "Researchers need to cover the same questions with everyone to compare answers. But why ask someone to explain a choice they’ve already explained? We took over a research firm’s AI chat prototype and built a system for designing studies, conducting interviews and comparing answers in about four months."
securityNote: "This is a project we worked on. We have agreed to keep the client and product names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "bfe019f0a8bc5111687de8ac4b26f3eaf5fffdc8243555910058eb76ac536dc0"
translatedAt: "2027-01-01T13:57:49.355Z"
translationModel: "openai-gpt-6"
---

## What if you already gave the answer?

Imagine a survey about a product you use in the morning. If you say you use it every day, it makes sense to ask why. If you’ve already explained that you can use it with one hand on busy mornings, asking why again makes it sound as though nobody is listening.

Other studies only need to establish how often people use the product. Even when researchers adjusted their instructions for different studies, the prototype sometimes kept asking the same kinds of questions.

## Separating the questions everyone gets from individual follow-ups

When we took over development in November 2025, the prototype sent instructions and the conversation history to the AI, which then wrote the next question. The hard part was returning to unanswered questions after a conversation branched off.

We proposed tracking the question order and progress of each interview. Researchers specify what to ask everyone. Where a reason matters, they can also define how much detail is enough.

The AI looks back over the conversation and asks about missing details. When it’s time to move on, the system checks the record to find the next unanswered question.

## Following an interview all the way to the client’s report

When researchers exported the results, each question and answer took up a separate row. Following a single interview could mean reading dozens of rows.

On February 10, 2026, we changed the export at the researchers’ request. The table showed each interview in one row, with up to 15 question-and-answer pairs across the columns. Researchers could compare how different people answered the same question. We added a test for the new format that day.

## Testing each change with sample conversations

On February 25, testers found that an interview could get stuck on one topic. The next day, we taught the system to detect repetition and move on. We also added a test that recreates the problem.

Could that fix cut short a useful follow-up? Whenever we changed how the AI asked questions, we used sample conversations to test when it should follow up and when it should move on.

By March, researchers could set a different interview plan for each study. The March 14 development report listed 2,544 automated checks across the system, covering everything from interview flow to on-screen actions. We documented how to release changes for the next developer.
