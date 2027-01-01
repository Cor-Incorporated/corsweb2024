---
title: "Linking attendance and grades to each student at a vocational school"
description: "Student records were spread across nine locations. Working for the school’s lead developer, we linked attendance and grades to individual students and migrated about 5.86 million rows."
category: "ai-contract"
tags: ["Cloud migration", "Core systems", "PostgreSQL", "Data migration"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "How could staff tell which attendance and grade records belonged to the same student? The old system and experienced staff held the rules for matching the records. We checked those rules and built them into the new system so incoming staff could follow each student’s history."
securityNote: "This is a project we worked on. We agreed with our client to keep the names of the school and the system private."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "3027dc0357d757b4ec4b121835e0f6a5ffac95410a1c9fccf480e0bcafde36c0"
translatedAt: "2027-01-01T11:11:24.923Z"
translationModel: "openai-gpt-6"
---

## Where were the records?

The firm hired to develop a vocational school’s academic records system asked us to migrate the student records. The school was also exploring future uses for AI.

We found records in nine locations, including three databases, spreadsheets and shared folders.

## What did we check first?

An attendance record is useful only if staff can tell which student it belongs to. The documentation did not explain all the rules for matching records.

We asked staff which records they compared in their daily work. We then built the rules we could confirm into the new system.

## How did we move the records?

We standardized how the system stores text so it could handle names written in different languages. We also built a name search.

We moved the records in stages. At each stage, the system automatically compared record counts before and after the move, and a second person checked the results. We limited access to what each person needed for work and recorded who performed each action.

## What did we hand over?

Over about eight months, we moved roughly 5.86 million rows across 30 tables to the cloud, with zero migration errors. We restored 54 of the 73 rules linking records.

We brought together 25 years of data covering about 7,000 students, 4.5 million attendance records and 134,000 grade records.

We designed how the records would be stored, migrated the data and delivered handover notes explaining our decisions. A separate team built the interface that uses these records. It went live in September 2026.
