---
title: "Generating a preliminary floor plan from a site plan"
description: "A prototype lets a property team explore how much house a lot could accommodate. We taught AI to identify rooms and roads and made the drawings editable for designers."
category: "ai-contract"
tags: ["Land acquisition", "Residential design", "Floor plan generation"]
publishedAt: 2027-01-01
summary: "Before making an offer, how can you tell how much house will fit on a lot? The team starts with a drawing showing the shape of the lot and nearby roads. We taught AI to read drawings, expanding from 5 types of labels to 27. In about six months, we built a prototype that generates draft floor plans and lets designers edit drawings."
securityNote: "This is a project we worked on. We have agreed to keep the client and service names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "4315530254dad969d1b0225b19c04d12e0ec36ae0f787c27bc69808b5204f0f7"
translatedAt: "2027-01-01T13:57:49.346Z"
translationModel: "openai-gpt-6"
---

## A competitor could buy the lot while the team waits for a drawing

An acquisitions team needs to know how much house will fit on a narrow lot before it can compare construction costs with local sale prices.

One property company our client interviewed reported waiting two to three days for its design team to supply a drawing. Our client wanted buyers to be able to generate a preliminary floor plan from a site plan while considering the purchase.

## Connecting the stairs to the hallway on each floor

In 2024, teaching AI to interpret residential drawings was new territory for us. Spotting stairs is only a start. To connect a hallway, you need to know where people enter and where they come out.

We started with 5 labels for features such as buildings, roads and orientation. We outlined rooms individually and gave separate labels to stairs going up from the ground floor and down from the floor above. Distinguishing individual rooms and storage spaces brought the total to 27 labels.

## Moving a room you already placed to make space next door

The system locates roads on a site plan and narrows down the area available for the house. The challenge is giving each room enough space while keeping rooms that people move between next to each other.

For example, the strips of space on either side of a kitchen may add up to enough space for a dining room, yet neither side is wide enough. The system goes back and tries a different spot for the kitchen. It searches for a layout that meets the requirements and generates a preliminary plan.

To see how designers placed actual houses, we imported ten pairs of drawings, each showing the same lot with and without a building. Some drawings mixed meters and millimeters. We built a tool that detects the units in each part, scales the drawings consistently and overlays them in red and blue for comparison.

## How can a designer move a wall in the drawing?

On June 10, 2025, we discussed how hard it was to move a wall when the drawing was an image.

The next day, we updated the interface. Designers could open a drawing, select a region and save the wall positions the AI identified in a format their design software could edit, all on one screen.

We began examining drawings in February 2025. That July, we moved the prototype and training data into the client’s cloud environment. We documented how to update the data so the next developer could add drawings and continue testing.
