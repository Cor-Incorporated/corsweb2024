---
title: "Core data migration at a vocational school — taking responsibility for the data platform and handing it over"
description: "A case study of a vocational school core data migration in which we spent about eight months handling the data platform under the lead development contractor."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a second-tier subcontractor, we spent approximately eight months handling the data platform (database migration, design and preparation) for a vocational school. We started by separating facts from hypotheses and moved the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client and system names have been abstracted in this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "34dc08cc30b5265ce8c7b5a895e616381ceefd66f400452da73ef5155d775d9d"
translatedAt: "2026-10-23T06:27:13.126Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

At a vocational school, a project that began with plans to renew the academic affairs system and use AI involved years of data spread across multiple SQL Server databases, FileMaker and Excel macros. Foreign key constraints were undefined and data integrity was maintained at the application level. Cor. saw a risk that simply transferring the data would lose years of tacit knowledge and cause confusion on the ground.

## Approach

Rather than immediately migrating the data, we began by thoroughly investigating the existing databases. During this investigation, we placed great importance on distinguishing between "established facts" and "hypotheses requiring verification." We verbalized table relationships and the meaning of the data by cross-referencing not only existing documentation but also actual on-site operations, ensuring that unverified hypotheses were not carried over into the design. For the migration target, we selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run), opting for a redesign aligned with current operations rather than a mere replication.

## Implementation

Based on the structure uncovered during the investigation, we redesigned the schema to support multinational names. The migration was conducted in phases rather than all at once, with a third-party double-check system established at each stage. For areas lacking foreign key constraints, we identified data relationships and made data integrity visible before reflecting it in the migration work.

- Migration source: Multiple SQL Server databases + FileMaker
- Migration target: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key initiatives: Separating facts from hypotheses, schema redesign supporting multinational names, third-party double-checks

## Results

Cor. was responsible for the data platform (database migration, design and preparation). By separating facts from hypotheses before designing, we made the relationships previously maintained as tacit knowledge explicit. After about eight months of work, we delivered the architectural decision records (ADRs) and a full handover package. Another team built the application on the database Cor. designed, and a minimal version was released in September 2026.

As the second-tier subcontractor responsible for the data platform, Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. We converted the encoding to UTF-8 and restored 54 of 73 foreign key constraints. We consolidated data for approximately 7,000 students, 4.5 million attendance records and 134,000 grades. We also built a read-only reference app that can search names from multiple countries.
