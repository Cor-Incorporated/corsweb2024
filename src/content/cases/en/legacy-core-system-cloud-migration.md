---
title: "Keeping student records traceable when staff change at a vocational school"
description: "With student records spread across nine locations, Cor. spent about eight months designing the data layer and migrating 5.86 million rows under the lead developer."
category: "ai-contract"
tags: ["Cloud migration", "Core systems", "PostgreSQL", "Data migration"]
publishedAt: 2026-07-02
updatedAt: 2027-01-01
summary: "How can a new staff member follow one student’s records from recruitment through attendance and career planning? As a subcontractor to the lead development firm, Cor. designed, prepared and migrated the data layer for a vocational school’s new academic system."
securityNote: "A confidentiality agreement limits the client and system details we can disclose."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "cf01903e00f6bc8994c575578490ce3eaf6c78c05cc7fcc932715cc20ed5fdc5"
translatedAt: "2027-01-01T07:20:30.865Z"
translationModel: "openai-gpt-6"
---

## The challenge

A vocational school was planning to replace its academic system and exploring future uses for AI. When staff changed, incoming colleagues needed to know where to find student information and how to interpret it.

## Our approach

We found records in nine locations, including three databases, Access, FileMaker, Excel macros and shared folders.

For example, the databases did not enforce how an attendance record linked to a student. The old application and staff procedures maintained that relationship. Simply copying the records would have lost the rule.

## Implementation

We separated what the documentation established from what staff still needed to confirm. After checking how each record was used, we encoded the verified relationships in PostgreSQL on Google Cloud.

We standardized text encoding on UTF-8 to support names from different languages. At each stage, we checked record counts and had a second person review the work.

## Results

Working under the lead developer, Cor. migrated about 5.86 million rows across 30 tables in roughly eight months, with zero migration errors. We restored 54 of 73 foreign key constraints, the rules that preserve relationships between records.

We consolidated 25 years of data covering about 7,000 students, 4.5 million attendance records and 134,000 grade records. Automated count checks, multilingual name search, least-privilege access and audit logs supported the new interface another team launched in September 2026.

We also delivered the design decisions and handover documents so future staff could trace why each choice was made.
