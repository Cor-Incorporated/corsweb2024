---
title: "Vocational School Core Data Migration: Managing and Handing Over the Data Infrastructure"
description: "A case study of managing the data infrastructure for approximately 8 months under a prime contractor during a core data migration for a vocational school."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a secondary contractor, we managed the data infrastructure (database migration, design, and organization) for approximately 8 months during a vocational school's core data migration. Starting with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client and system names have been abstracted in this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "0410b8d88feba1e49095794b7e06e03ef0bdafcef4e7f6b778f3a7e1489df69b"
translatedAt: "2026-10-23T06:27:13.126Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

In a project that began with consultations on modernizing an academic affairs system and leveraging AI at a vocational school, years of data had accumulated across multiple SQL Server databases, FileMaker, and Excel macros. Foreign key constraints were not defined, and data consistency was maintained purely through operational logic on the application side. Cor. determined that simply copying this data over would risk failing to transfer years of tacit operational knowledge, potentially causing chaos for on-site staff.

## Approach

Rather than immediately migrating the data, we began by thoroughly investigating the existing databases. During this investigation, we placed great importance on distinguishing between "established facts" and "hypotheses requiring verification." We verbalized table relationships and the meaning of the data by cross-referencing not only existing documentation but also actual on-site operations, ensuring that unverified hypotheses were not carried over into the design. For the migration target, we selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run), opting for a redesign aligned with current operations rather than a mere replication.

## Implementation

Based on the structure uncovered during the investigation, we redesigned the schema to support multinational names. The migration was conducted in phases rather than all at once, with a third-party double-check system established at each stage. For areas lacking foreign key constraints, we identified data relationships and made data integrity visible before reflecting it in the migration work.

- Migration source: Multiple SQL Server databases + FileMaker
- Migration target: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key initiatives: Separating facts from hypotheses, schema redesign supporting multinational names, third-party double-checks

## Results

Cor. was responsible for the data platform (database migration, design, and organization). By sorting facts from hypotheses before beginning design work, consistency that had previously relied on tacit knowledge was made visible. After completing approximately eight months of assigned work, we delivered Architecture Decision Records (ADR) along with a complete set of handover documentation. Another team developed an application on top of the database designed by Cor., which was released in its minimum configuration in September 2026.

As the team responsible for the data platform (secondary contractor), Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. The character encoding was converted to UTF-8, and 54 out of 73 foreign key constraints were restored. We consolidated data for approximately 7,000 students, about 4.5 million attendance records, and roughly 134,000 grade records, and also built a read-only lookup application that supports searches by multinational names.
