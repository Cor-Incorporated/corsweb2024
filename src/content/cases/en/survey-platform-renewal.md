---
title: "Testing changes before adding follow-up questions to a survey"
description: "After taking over a survey platform, we introduced automated tests and a release process, then launched AI-generated follow-up questions."
category: "ai-contract"
tags: ["Platform modernization", "CI/CD", "FastAPI", "AI agents"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "The team wanted to ask respondents why they gave a particular answer. When Cor. took over development, even adding one question meant a long check for unintended effects elsewhere."
securityNote: "A confidentiality agreement limits the client and product details we can disclose."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "4ffe0ea6c2533d0c439f4f9e035700aae50fa7b5dc385b4378e07e6f3abf0bf6"
translatedAt: "2027-01-01T07:20:30.869Z"
translationModel: "openai-gpt-6"
---

## The challenge

The plan was to let AI choose the next question based on the previous answer. The existing fixed questionnaire had few automated tests and no consistent release process.

## Our approach

We documented what to check whenever the team added a feature. We also reviewed who could access survey responses.

## Implementation

We added about 2,500 tests and organized checks and releases into 27 automated workflows. Managing server configuration as code made it easier to trace what happened when something went wrong.

We then built the follow-up feature so the team could switch between several AI models depending on the task.

## Results

Between November 2025 and March 2026, we upgraded the platform and brought the conversational feature into production. It saw 484 uses across 12 projects.

The platform averaged 2.5 deployments per day. The median time from opening a pull request to merging it was 24 minutes.
