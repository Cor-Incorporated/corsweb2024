---
title: "A system that automatically generates floor plans from site plans"
description: "We built a system for sales teams to show buyers the layout of a new home. It generates floor plans from a site plan and lets designers edit the drawings."
category: "ai-contract"
tags: ["Home sales", "Single-family homes", "Floor plan generation"]
publishedAt: 2027-01-01
updatedAt: 2027-01-02
summary: "What if a sales rep could simply say what a buyer wanted in a new home and show them a floor plan during the meeting? That was our client’s goal. In about six months, we built a system that automatically generates floor plans from a site plan."
securityNote: "This is a project we worked on. We have agreed to keep the client and service names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "b779cc61b7ab75226c04b75ee1bada998fbf779f1c247480ee0220d5ce3c735f"
translatedAt: "2027-01-01T23:08:30.790Z"
translationModel: "openai-gpt-6"
---

## What can a sales rep show a family planning a new home?

Imagine a family meeting with a builder to discuss a new house. They want space for a dining table right next to the kitchen.

The only drawing the sales rep has is a site plan showing the shape of the lot and the road alongside it. The floor area alone tells the family little about where the table would be when they stand in the kitchen.

With a floor plan in front of them, the family and the sales rep can trace the route from the kitchen to the table and see how far they would have to walk. Our client wanted sales reps to be able to propose a layout by speaking or typing the family’s preferences, without having to use design software.

## Making room for a dining area next to the kitchen

We built a system that locates the road on a site plan, narrows down where the house can go and arranges rooms within that space.

The strips of space on either side of a kitchen may add up to enough space for a dining room, yet neither side is wide enough. The system goes back and tries a different spot for the kitchen. It looks for a layout that keeps the two rooms together and gives each enough space, then draws the floor plan.

## Connecting the stairs to the hallway on each floor

In 2024, teaching AI to interpret residential drawings was new territory for us. Spotting the stairs is only a start. To connect a hallway, you need to know which end of the staircase people use on each floor.

We began by labeling features such as buildings, roads and orientation. We outlined each room and used separate labels for stairs going up from the ground floor and down from the floor above. Distinguishing individual rooms and storage spaces took us from 5 types of labels to 27.

To compare layouts with real designs, we imported ten pairs of drawings. Each pair showed the same site with and without a house. Some drawings mixed meters and millimeters, so we built a tool that identifies the units in each part, scales the drawings consistently and overlays them in red and blue.

## Letting designers move walls to suit a family’s needs

On June 10, 2025, we discussed how hard it was to move a wall when the drawing was an image.

The next day, we updated the interface. Designers could open a drawing, select a region and save the wall positions the AI identified in a format their design software could edit, all on one screen.

We began examining drawings in February 2025. That July, we moved the system and training data into the client’s cloud environment. We documented how to update the data so the next developer could add drawings and continue testing.
