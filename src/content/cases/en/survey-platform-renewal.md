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
translationSourceHash: "efd025842a53e22fd155280d7a4762b7785a853c1751f07f200438dee707ebad"
translatedAt: "2027-01-01T12:36:51.524Z"
translationModel: "openai-gpt-6"
---

## Asking why while the survey is still open

Suppose someone says a service was difficult to use. Which step gave them trouble? A fixed list of questions leaves no room to follow up on the answer.

## What stood in the way

When we took over development, few automated tests checked whether existing features still worked. There was no agreed process for releasing changes to users.

## Preparing to release changes

We documented what to check whenever the team added a feature. We also reviewed who could access survey responses.

We put about 2,500 tests in place and automated checks and releases. Managing server configuration as code made it easier to trace what happened when something went wrong.

We then built a feature that uses AI to read each response and ask a follow-up question. Survey authors can set a separate limit on the number of follow-ups for each question. The team can switch between several AI models depending on the task.

## How the platform was used

Between November 2025 and March 2026, we upgraded the platform and brought the conversational feature into production. It saw 484 uses across 12 projects.

The platform averaged 2.5 deployments per day. The median time from opening a pull request to merging it was 24 minutes.
