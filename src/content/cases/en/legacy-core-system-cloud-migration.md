---
title: "Vocational School Core Data Migration: Managing and Handing Over the Data Infrastructure"
description: "A case study of managing the data infrastructure for approximately eight months under the primary development contractor during a vocational school's core data migration."
category: "ai-contract"
tags: ["Cloud Migration", "Core System", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-09
summary: "As a secondary contractor, we managed the data infrastructure (DB migration, design, and organization) for approximately eight months during a vocational school's core data migration. Starting with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client names and system names have been abstracted in this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "1d7c8043cf19011f2b888bbd69173cfe45d4f579bca4c449f865dc112d6c222a"
translatedAt: "2026-12-09T02:34:45.522Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

At a vocational school, in a project that began with consultations regarding renewing their academic affairs system and utilizing AI, data accumulated over many years was scattered across nine locations, including three databases, Access, FileMaker, Excel macros, and shared folders. Foreign key constraints were not defined, and data integrity was maintained purely through application-level operations. Cor. considered that simply transferring such data carried the risk of losing years of tacit knowledge and causing confusion on site.

## Approach

Rather than moving data immediately, we began by investigating the existing databases. During the investigation, we placed great importance on distinguishing and organizing "confirmed facts" and "hypotheses requiring verification." We articulated table relationships and data definitions not only against documentation but also in light of actual on-site operations, ensuring that mere hypotheses were not carried over into the design. We selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run) as the migration destination, choosing a redesign tailored to current operations rather than a simple replication.

## Implementation

Based on the structure uncovered during the investigation, we redesigned the schema to accommodate multinational names. The migration was carried out in stages rather than all at once, establishing a system of third-party double-checks at each stage. For areas lacking foreign key constraints, we identified data relationships and made integrity visible before reflecting them in the migration work.

- Source: 3 databases + FileMaker
- Destination: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key initiatives: Distinguishing facts from hypotheses, schema redesign supporting multinational names, third-party double-checks

## Results

Cor. was in charge of the data infrastructure (DB migration, design, and cleanup). By sorting out facts and hypotheses before entering the design phase, the integrity that had previously relied on tacit knowledge was made visible. Upon completing approximately eight months of assigned work, we delivered Architectural Decision Records (ADR) and a complete set of handover materials.

As the secondary contractor responsible for the data infrastructure, Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. The character encoding was converted to UTF-8, and 54 out of 73 foreign key constraints were restored.

Integrating 25 years of records—encompassing approximately 7,000 students, about 4.5 million attendance records, and around 134,000 grade records—we built automated record count reconciliation, multinational name searches, and a security-focused architecture (least privilege and audit logging). This supported the new interface deployed in September 2026 by another team.

For name searches, we provided a read-only reference application. The application developed by the other team was released with a minimal configuration running on the database designed by Cor.
