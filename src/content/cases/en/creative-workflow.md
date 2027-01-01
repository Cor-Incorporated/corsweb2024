---
title: "Turning early access to video AI into a subscription service for creators"
description: "We tested new AI tools while building a service that combines story planning, image and video creation, project history, membership and payments."
category: "ai-contract"
tags: ["Video production", "Generative AI", "Subscription service"]
publishedAt: 2027-01-01
summary: "Our client wanted creators to use AI models that were still in preview. In about six months, we brought story planning, image and video creation, sign-up and payments into one service. When the client asked to animate a character’s lips to match a recording, we added the feature in two weeks."
securityNote: "This is a project we worked on. We have agreed to keep the client and service names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "a4a0e4522f4dd87fb269cd13d187be0ab2deb03b7c3019fc2aef5a99063b7c15"
translatedAt: "2027-01-01T13:50:45.506Z"
translationModel: "openai-gpt-6"
---

## One video can span many conversations

Our client was planning a course on creative work with AI. They had a prototype for chatting with AI and generating images and videos. They wanted students to keep using the service for their own projects after the course.

A creator might plan the story in one conversation and draw the characters in another. When they want to try animating a picture with a different AI tool, where do they find it?

We proposed keeping the conversations for each project together. Beginners can choose how the AI speaks to them on screen without writing lengthy instructions.

## Preserving the voice and timing of a recording

On January 15, 2026, the client asked to use recorded speech in videos. Sending a written script alone would lose the speaker’s voice and timing.

Creators could already plan a story with Gemini, make pictures and turn them into video. We connected a second video tool that takes a picture and a recording together. Two weeks later, on January 29, we added a screen where creators select both files to animate the character’s lips in sync with the voice.

## One button for creators, different instructions behind the scenes

On the evening of February 22, we received a report that the first attempt to make a video often failed. The same AI needed different instructions depending on whether the creator started with text alone or supplied a picture.

The next day, we changed the service to adjust the instructions automatically. We confirmed in production that it accepted both kinds of requests.

## Should an unreadable image count against a member’s allowance?

Each plan lets members make a limited number of videos. If the AI can’t read a chosen image, making a different video without it would use up one of those attempts on something the creator never wanted.

We stop the request before video creation begins and suggest changing the image format or size. At that point, the member still has the same number of attempts left.

We also built sign-up, payments and a usage dashboard for the operator. On February 24, a paid account appeared to be on the free plan. We fixed the display and checked it in production that day.

In April, about six months after the November 2025 prototype, we went over the documentation and outstanding issues with the next developer.
