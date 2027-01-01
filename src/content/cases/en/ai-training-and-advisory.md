---
title: "Training teams to check AI replies against their own procedures"
description: "We built a hands-on exercise in which learners revise the instructions for an AI assistant and compare its replies to the same incomplete incident report."
category: "tech-culture"
tags: ["AI training", "Course development", "Technical advisory"]
publishedAt: 2027-01-01
summary: "Can the next person on duty tell what still needs checking from an AI draft? We built a training exercise that lets learners change the instructions and compare replies to the same report."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "902eee98d17ef46826c651082acaeb3d9477b18baf73448e6d223b9510f6a80c"
translatedAt: "2027-01-01T12:36:51.512Z"
translationModel: "openai-gpt-6"
---

## Was it the same fault as last week?

An indicator light looked unusual yesterday evening. An exhibit stopped working last week. Should the help desk treat this as the same fault? We wrote this fictional request for the exercise.

The report leaves out key details. Which device was it? When did it happen? What warning appeared, and what did it affect?

## What the first reply missed

The first AI draft asked for the missing information. It still missed a step in the exercise’s help desk procedure.

Staff use a standard label, “要確認” (“Needs confirmation”), to tell the next person that a decision is still pending. The first draft lacked that label.

## Trying new instructions on the same report

Learners tell the AI to start its reply with the label whenever essential details are missing. They run the same report again and check both the opening line and the follow-up questions.

In the [sample replies from our public training materials](https://github.com/EngineerCafeJP/devtips-b-rsi-starter/tree/8fa723b976e5d97ffb2da9aa66bc2ce9f8e8da01/demo/sample_logs), the revised reply begins with the label.

Learners then adapt the exercise to their own work. They decide which missing details call for a follow-up question.

## Our separate training and advisory work

In other projects, we delivered training for a large manufacturer and taught a course on language models for a data analytics company. We also led a workshop on running AI on in-house equipment.

We served as technical advisers on a separate project to generate meeting minutes using AI on the iPhone itself.
