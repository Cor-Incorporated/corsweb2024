---
title: "Generating a preliminary floor plan from a site plan"
description: "We labeled drawings for AI training and built a prototype that generates floor plans from a site plan so property teams can assess a potential purchase."
category: "ai-contract"
tags: ["Land acquisition", "Residential design", "Floor plan generation"]
publishedAt: 2027-01-01
summary: "How much house could fit on this lot? To help property teams weigh a purchase, we went from labeling drawings for AI training to a working floor plan generator in about six months."
securityNote: "This is a project we worked on. We have agreed to keep the client and service names private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "791b40ae7b0dc533dd43e4f7596f74a493c8f59ecea634fb96929f4f57e2ef68"
translatedAt: "2027-01-01T13:28:43.141Z"
translationModel: "openai-gpt-6"
---

## A competitor could buy the lot while the team waits for a drawing

Before making an offer on a narrow lot, an acquisitions team needs an idea of how much house will fit. A rough drawing showing the building’s size and position helps the team weigh construction costs against local sale prices.

One property company our client interviewed reported waiting two to three days for a drawing from its in-house design team. Our client wanted buyers to be able to generate a preliminary floor plan from a site plan while considering the purchase.

## Teaching AI to tell a room from a road

In 2024, interpreting residential computer-aided design (CAD) drawings with AI was new territory for us. A line on its own tells you little about whether it marks a wall or the edge of a road.

We started by outlining individual rooms. We marked each floor, the building footprint, roads and orientation to teach the AI what the drawings showed and where.

## Comparing the same site with and without a building

We imported ten pairs of CAD drawings. Each pair showed the same lot before and after a designer added a house. Some drawings mixed meters and millimeters.

We built a tool to identify the units in each part of a drawing and scale both plans consistently. Overlaying one in blue and the other in red showed where the designer placed the building.

To generate a layout, the prototype reads the site plan image to locate roads and identify space for the building. It then places rooms within that space according to size requirements and which rooms should be next to each other.

## Giving designers a plan they can edit

On June 10, 2025, we discussed how hard it was to move a wall when the drawing was just an image. The next day, we updated the interface. Designers could open a drawing, select a region and save the wall positions detected by AI in an editable CAD format, all on one screen.

We began examining the drawings in February. In July, we moved the prototype and training data into the client’s cloud environment. We documented how to update the data so the next developer could add drawings and continue testing.
