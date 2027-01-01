---
title: "A subscription service where creators can plan and make videos in a chat"
description: "We built a service on Google Cloud where creators can plan scenes with Gemini and make videos from images and recorded voices."
category: "ai-contract"
tags: ["Video production", "Generative AI", "Subscription service"]
publishedAt: 2027-01-01
summary: "Creators can brainstorm a video with Gemini, make images for each scene and animate a character to match a recorded voice. We brought several AI models together in a chat-based service on Google Cloud."
securityNote: "This is a project we worked on. We have agreed to keep the client and service names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "6ea08404b862f9215bdd5834f4a0d5528e6ddb813730e830c1db5e71282b5ed9"
translatedAt: "2027-01-01T13:28:43.134Z"
translationModel: "openai-gpt-6"
---

## Where did I leave off yesterday?

Our client was planning a course on creative work with AI. They had a prototype for chatting with AI and generating images and videos. They wanted to offer a service that students could keep using for their own projects after the course.

A creator might plan the story in one conversation and draw the characters in another. With each new project, finding the right chats to resume work got harder.

## Keeping chats together and choosing a model for each task

We proposed a chat interface that groups conversations by project. Beginners can choose how the AI should speak to them without having to write lengthy instructions.

Creators use Gemini to plan their story and make images. They can then use Veo to turn text or a still image into a video.

## Making a character speak in a recorded voice

On January 15, 2026, the client asked to use their own recordings in videos. To preserve the speaker’s voice and timing, we needed to use the recording itself.

We connected another video model that accepts both an image and an audio file. Two weeks later, on January 29, we added a screen where creators can select a picture and a recording to make a character’s lips move in sync with the voice.

## From a prototype to a subscription service

Starting with the November 2025 prototype, we built the subscription service on Google Cloud. Members can sign in and reopen earlier conversations. The operator can check each member’s subscription and usage.

On February 24, a user reported that a paid account appeared to be on the free plan. We changed the page to wait for subscription data before displaying the plan and verified the fix in production that day.

In April, about six months after the prototype, we went through the documentation and outstanding issues with the next developer.
