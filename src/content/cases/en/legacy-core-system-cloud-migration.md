---
title: "Linking attendance and grades to each student at a vocational school"
description: "Student records were spread across nine locations. Working for the school’s lead developer, we linked attendance and grades to individual students and migrated about 5.86 million rows."
category: "ai-contract"
tags: ["Cloud migration", "Core systems", "PostgreSQL", "Data migration"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "When staff changed roles, their successors needed to follow each student’s attendance and grades. Knowing which records to compare depended on the experience of the person handing over the work."
securityNote: "This is a project we worked on. We agreed with our client to keep the names of the school and the system private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "63595489334f13c90258952be37815049f28c9d547921061f9bb722f06838795"
translatedAt: "2027-01-01T11:46:33.293Z"
translationModel: "openai-gpt-6"
---

## Handing over student records

At the school, different people tracked prospective students, daily attendance and graduates’ next steps. The school wanted a single system so staff taking over could follow each student’s progress. It was also exploring future uses for AI.

The company developing the school’s new system asked us to move the student records into it.

## Records in nine places

We found records in three databases, spreadsheets on teachers’ computers and shared folders.

Which student and course did an attendance entry belong to? Staff relied on the old system and their own judgment to make those connections. The documentation covered only some of the rules.

## What we asked staff

We asked staff which records they compared in their day-to-day work. We built the matching rules we could confirm into the new system.

We standardized how the system stores text to support names written in different languages. We also built a name search.

We moved the records in stages. At each stage, the system automatically compared record counts before and after the move, and a second person checked the results. We restricted access to those who needed the records for work and logged who performed each action.

## A history for each student

Over about eight months, we moved roughly 5.86 million rows across 30 tables to the cloud, with zero migration errors. We restored 54 of the 73 rules linking records.

We brought together 25 years of data covering about 7,000 students, 4.5 million attendance records and 134,000 grade records.

Our role was to design how the records would be stored and move the data. We supplied handover materials and documented the reasons behind our design. A separate team built the interface that uses these records. It went live in September 2026.
