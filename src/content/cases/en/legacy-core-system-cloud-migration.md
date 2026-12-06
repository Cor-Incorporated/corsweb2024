---
title: "Vocational School Core Data Migration: Managing and Handing Over the Data Infrastructure"
description: "A case study of managing the data infrastructure for approximately 8 months under a prime contractor during a core data migration for a vocational school."
category: "ai-contract"
tags: ["Cloud Migration", "Core Systems", "PostgreSQL", "Data Migration"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "As a secondary contractor, we managed the data infrastructure (database migration, design, and organization) for approximately 8 months during a vocational school's core data migration. Starting with an investigation that separated facts from hypotheses, we migrated the data to the cloud."
securityNote: "Due to an NDA, identifying details such as client and system names have been generalized in this case study."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "0410b8d88feba1e49095794b7e06e03ef0bdafcef4e7f6b778f3a7e1489df69b"
translatedAt: "2026-12-06T11:40:55.505Z"
translationModel: "gemini-3.8-flash"
---

## Challenges

In a project that began with consultations on modernizing an academic affairs system and leveraging AI at a vocational school, years of data had accumulated across multiple SQL Server databases, FileMaker, and Excel macros. Foreign key constraints were not defined, and data consistency was maintained purely through operational logic on the application side. Cor. determined that simply copying this data over would risk failing to transfer years of tacit operational knowledge, potentially causing chaos for on-site staff.

## Approach

Rather than immediately migrating the data, we began by investigating the existing databases. During the investigation, we placed great emphasis on separating "established facts" from "hypotheses requiring confirmation." We articulated table relationships and data definitions not only against documentation but also against actual day-to-day operations, ensuring that unverified hypotheses were not carried over into the design. We selected Google Cloud (Cloud SQL / PostgreSQL + Cloud Run) as the destination, choosing to redesign the system around current operations rather than creating a mere replica.

## Implementation

Based on the structure clarified through the investigation, we redesigned the schema to accommodate multinational names. Instead of migrating everything at once, we proceeded in phases, establishing a system for third-party double-checks at each stage. For areas lacking foreign key constraints, we identified data relationships, made data consistency visible, and reflected this in the migration work.

- Source: Multiple SQL Server databases + FileMaker
- Destination: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Key Initiatives: Sorting facts from hypotheses, schema redesign for multinational names, third-party double-checks

## Results

Cor. was responsible for the data platform (database migration, design, and organization). By sorting facts from hypotheses before beginning design work, consistency that had previously relied on tacit knowledge was made visible. After completing approximately eight months of assigned work, we delivered Architecture Decision Records (ADR) along with a complete set of handover documentation. Another team developed an application on top of the database designed by Cor., which was released in its minimum viable configuration in September 2026.

As the team responsible for the data platform (secondary contractor), Cor. migrated 30 tables and approximately 5.86 million rows with zero errors. The character encoding was converted to UTF-8, and 54 out of 73 foreign key constraints were restored. We consolidated data for approximately 7,000 students, about 4.5 million attendance records, and roughly 134,000 grade records, and also built a read-only lookup application that supports searches by multinational names.
