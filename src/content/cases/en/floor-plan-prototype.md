---
title: "Drafting a home’s floor plan from a site drawing"
description: "Our prototype uses AI to locate buildings and roads on a drawing, then suggests a layout. See how it places the dining area next to the kitchen."
category: "ai-contract"
tags: ["Home design", "Floor plans", "Image recognition", "Prototype"]
publishedAt: 2027-01-01
summary: "Our client needed a way to draft an initial floor plan more quickly. We built a prototype that suggests a room layout for a designer to review."
securityNote: "We have agreed to keep the client and product names private. The example uses illustrative sites."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "a11aac96323bacc28fd801a64ffc94c9187733c66c4ff1ea77ec68b689babcf1"
translatedAt: "2027-01-01T12:36:51.522Z"
translationModel: "openai-gpt-6"
---

## A sketch to discuss with the homeowner

Where could the front entrance go? Would the dining area fit next to the kitchen? Both depend on the shape of the site and how much space each room needs.

We explored how much of that first sketch a designer could delegate to software.

## What the drawing tells us and what the designer decides

A site drawing can show buildings and roads. It doesn’t tell us which rooms the designer wants next to each other.

We reviewed building requirements and design rules. We specified each room’s size and which rooms should sit side by side in the software.

## Finding space for each room

From March to July 2025, we developed two parts of the prototype. One uses AI to identify buildings and roads on the drawing. The other looks for places to put the rooms.

The software divides the available area into a grid and places the entrance first. It puts the living room next to the entrance and the kitchen next to the living room. It then checks for enough room beside the kitchen to fit the dining area.

## What changes when the entrance moves?

We ran the layout component on a rectangular site, then marked its lower left corner as unavailable. The entrance moved from the lower left to the lower right. The dining area stayed next to the kitchen in both drafts.

Adjacent rooms don’t necessarily make it easy to carry dinner to the table. The designer still needs to check the route on the plan.

We defined how the client’s designer would review the draft as part of the prototype. The designer remains responsible for assessing code compliance.
