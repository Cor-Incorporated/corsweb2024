---
title: "Vocational School Core Data Migration: Managing and Handing Over the Data Infrastructure"
description: "A case study of managing the data infrastructure for approximately 8 months under a prime contractor during a vocational school's core data migration."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a secondary subcontractor, we managed the data infrastructure (database migration, design, and organization) for approximately 8 months for a vocational school's core data migration. Starting with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client names and system names have been generalized in this publication."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "cd3d5e5e22f9ea3b7943e5a6b132d6f8393a05906d01412cf6c1204acf613ac8"
translatedAt: "2026-12-08T14:17:22.598Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

For a vocational school, in a project that began with consultations on modernizing its academic affairs system and adopting AI, years of historical data were scattered and stored across nine different locations, including three databases, Access, FileMaker, Excel macros, and shared folders. Foreign key constraints were not defined, and data integrity was maintained purely through application-level operations. Cor. considered that simply transferring this data as-is risked losing years of tacit operational knowledge and causing confusion on the ground.

## Approach

Rather than immediately migrating the data, we began by thoroughly investigating the existing databases. During this investigation, we prioritized separating "confirmed facts" from "hypotheses requiring verification." We articulated table relationships and data definitions by cross-referencing not only existing documentation but also actual on-site operations, ensuring that unverified hypotheses were never carried over into the design. Choosing Google Cloud (Cloud SQL / PostgreSQL + Cloud Run) as the migration target, we opted for a redesign tailored to current business operations rather than simple replication.

## Implementation

Based on the structure clarified through our investigation, we redesigned the schema to accommodate multinational names. Instead of performing the migration all at once, we proceeded in phases, establishing a framework for third-party double-checks at each stage. For areas lacking foreign key constraints, we also identified the underlying data relationships and made data integrity transparent before incorporating them into the migration process.

- Migration source: 3 databases + FileMaker
- Migration target: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key highlights: Separating facts from hypotheses, schema redesign for multinational names, third-party double-checks

## Results

Cor. was in charge of the data infrastructure (database migration, design, and organization). By sorting facts from hypotheses before entering the design phase, integrity that previously relied on tacit knowledge was made transparent. Completing approximately eight months of work within our scope, we delivered Architectural Decision Records (ADRs) along with a complete set of handover documentation.

As the subcontractor handling the data infrastructure, Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. The character encoding was changed to UTF-8, and 54 out of 73 foreign key constraints were restored.

Integrating 25 years of records—encompassing roughly 7,000 students, about 4.5 million attendance records, and around 134,000 grade entries—we built automated record count reconciliation, multinational name search, and a secure design (least privilege and audit logs). This supported the new front-end interface built by another team, which went live in September 2026.

For the name search, we provided a read-only reference application. The other team's application was launched with a minimal footprint running on top of the database designed by Cor.
