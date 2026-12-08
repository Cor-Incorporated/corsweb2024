---
title: "Vocational School Core Data Migration: Managing and Handing Over the Data Infrastructure"
description: "A case study of managing the data infrastructure for approximately 8 months under a prime contractor during a vocational school's core data migration."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a subcontractor, we managed the data infrastructure (database migration, design, and organization) for about 8 months during a vocational school's core data migration. Starting with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to NDA obligations, identifying information such as client names and system names has been abstracted for this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "a0d699f41d7461376c326022a87c35801661c7272e2c2e560afe850df9dcc65f"
translatedAt: "2026-12-08T13:31:21.548Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

In a project that began with consultations on modernizing the academic affairs system and utilizing AI for a vocational school, years of accumulated data were scattered across multiple SQL Server databases, FileMaker, and Excel macros. With no foreign key constraints defined, data consistency was maintained purely through application-level operations. Cor. recognized that simply transferring this data as-is risked losing years of tacit operational knowledge and causing confusion on the ground.

## Approach

Rather than immediately migrating the data, we began by thoroughly investigating the existing databases. During the investigation, we placed great importance on distinguishing between "established facts" and "hypotheses requiring verification." We articulated table relationships and data meanings not only against existing documentation but also in light of actual day-to-day operations, ensuring that unverified hypotheses were not carried over into the design phase. We selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run) as the migration destination and chose to redesign the data structure to fit current business operations rather than performing a simple replication.

## Implementation

Based on the structure clarified through the investigation, we redesigned the schema to accommodate multinational names. The migration was executed in phases rather than all at once, establishing a third-party double-check system at each stage. For areas lacking foreign key constraints, we identified data relationships, made data consistency visible, and reflected those findings in the migration work.

- Migration source: Multiple SQL Server databases + FileMaker
- Migration destination: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key initiatives: Separating facts from hypotheses, schema redesign to support multinational names, third-party double-checks

## Results

Cor. was responsible for the data platform (DB migration, design, and organization). By categorizing facts and hypotheses before proceeding to design, consistency that had previously relied on tacit knowledge was made visible. Upon completing our assigned scope of work over approximately eight months, we delivered a comprehensive set of Architecture Decision Records (ADRs) and handover documentation.

As the contractor responsible for the data platform (secondary subcontractor), Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. The character encoding was converted to UTF-8, and 54 out of 73 foreign key constraints were restored.

We consolidated 25 years of records—covering approximately 7,000 students, roughly 4.5 million attendance records, and about 134,000 grade records—and established automated record count verification, multinational name search, and a secure design (principle of least privilege, audit logging). This supported the launch of a new UI by another team (scheduled for September 2026).

For name searches, we provided a read-only lookup application. The application developed by the other team was released with a minimal viable architecture operating on top of the database designed by Cor.
