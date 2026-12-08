---
title: "Core Data Migration for a Vocational School — Managing and Handing Over the Data Infrastructure"
description: "A case study on a core data migration for a vocational school, where we were responsible for the data infrastructure for approximately 8 months under the development company serving as the prime contractor."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a second-tier subcontractor, we were responsible for the data infrastructure (database migration, design, and preparation) for approximately 8 months during a vocational school's core data migration. Beginning with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client and system names have been abstracted in this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "0410b8d88feba1e49095794b7e06e03ef0bdafcef4e7f6b778f3a7e1489df69b"
translatedAt: "2026-10-23T06:27:13.126Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

At a vocational school, a project began with a consultation on modernizing the academic affairs system and using AI. Years of data had accumulated across multiple SQL Server databases, FileMaker, Excel macros, and other sources. Foreign key constraints were not defined, and data integrity relied entirely on application-level operations. Cor. recognized that simply transferring this data carried the risk of losing years of tacit knowledge and causing confusion on the ground.

## Approach

Rather than immediately migrating the data, we began by thoroughly investigating the existing databases. During this investigation, we placed great importance on distinguishing between "established facts" and "hypotheses requiring verification." We verbalized table relationships and the meaning of the data by cross-referencing not only existing documentation but also actual on-site operations, ensuring that unverified hypotheses were not carried over into the design. For the migration target, we selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run), opting for a redesign aligned with current operations rather than a mere replication.

## Implementation

Based on the structure uncovered during the investigation, we redesigned the schema to support multinational names. The migration was conducted in phases rather than all at once, with a third-party double-check system established at each stage. For areas lacking foreign key constraints, we identified data relationships and made data integrity visible before reflecting it in the migration work.

- Migration source: Multiple SQL Server databases + FileMaker
- Migration target: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key initiatives: Separating facts from hypotheses, schema redesign supporting multinational names, third-party double-checks

## Results

Cor. was responsible for the data infrastructure (database migration, design, and preparation). By sorting facts from hypotheses before starting the design, integrity that had previously relied on tacit knowledge was made visible. After approximately 8 months of work, Cor. delivered the decision records (ADRs) and a complete set of handover materials. Another team developed an application on the database designed by Cor. The application was released in a minimal configuration in September 2026.

As the second-tier subcontractor responsible for the data infrastructure, Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. We changed the character encoding to UTF-8 and restored 54 of 73 foreign key constraints. We consolidated data for approximately 7,000 students, along with about 4.5 million attendance records and about 134,000 grade records. We also built a read-only lookup application that supports searches by multinational names.
