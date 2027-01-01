---
title: "Adding follow-up questions that adapt to each survey response"
description: "After taking over a survey platform, we introduced automated tests and a release process, then launched AI-generated follow-up questions."
category: "ai-contract"
tags: ["Platform modernization", "CI/CD", "FastAPI", "AI agents"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "A survey with a fixed sequence of questions couldn’t ask why someone gave a particular answer. We took over development and added a feature that uses AI to choose the next question based on the response."
securityNote: "This is a project we worked on. We agreed with our client to keep the company and product names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "9968a271db1f795a223ea050690304232cd7ccc4c822fda74a8d384b32363840"
translatedAt: "2027-01-01T11:46:33.295Z"
translationModel: "openai-gpt-6"
---

## Asking why while the survey is still open

The team wanted AI to read each response and choose the next question for a survey that had always followed a fixed sequence.

## What stood in the way

When we took over development, few automated tests checked whether existing features still worked. There was no agreed process for releasing changes to users.

## Preparing to release changes

We documented what to check whenever the team added a feature. We also reviewed who could access survey responses.

We put about 2,500 tests in place and organized checks and releases into 27 automated workflows. Managing server configuration as code made it easier to trace what happened when something went wrong.

We then built the follow-up feature. The team can switch between several AI models depending on the task.

## How the platform was used

Between November 2025 and March 2026, we upgraded the platform and brought the conversational feature into production. It saw 484 uses across 12 projects.

The platform averaged 2.5 deployments per day. The median time from opening a pull request to merging it was 24 minutes.
