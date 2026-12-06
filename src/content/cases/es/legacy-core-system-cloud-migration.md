---
title: "Migración de datos del sistema central de una escuela vocacional: gestión y traspaso de la infraestructura de datos"
description: "Caso práctico de la migración de datos centrales de una escuela vocacional, donde gestionamos la infraestructura de datos durante unos 8 meses bajo la dirección de la empresa desarrolladora principal."
category: "ai-contract"
tags: ["Migración a la nube", "Sistema central", "PostgreSQL", "Migración de datos"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "En la migración de datos del sistema central de una escuela vocacional, nos encargamos como subcontratista secundario de la infraestructura de datos (migración, diseño y optimización de bases de datos) durante aproximadamente 8 meses. Comenzamos clasificando minuciosamente hechos e hipótesis para luego trasladar los datos a la nube."
securityNote: "Debido a un acuerdo de confidencialidad (NDA), se han anonimizado los nombres del cliente, del sistema y demás información que pudiera permitir su identificación."
isDraft: false
featured: false
lang: "es"
translationSourceHash: "0410b8d88feba1e49095794b7e06e03ef0bdafcef4e7f6b778f3a7e1489df69b"
translatedAt: "2026-12-06T11:43:59.952Z"
translationModel: "gemini-3.8-flash"
---

## El desafío

En un instituto de formación profesional, en un proyecto que comenzó a partir de consultas sobre la renovación del sistema de gestión académica y el aprovechamiento de la IA, los datos acumulados a lo largo de muchos años se encontraban dispersos entre múltiples bases de datos de SQL Server, FileMaker, macros de Excel, entre otros. No se habían definido restricciones de clave foránea y la coherencia entre los datos se mantenía únicamente mediante la operativa a nivel de aplicación. Cor. consideró que limitarse a transferir estos datos directamente conllevaba el riesgo de perder el conocimiento tácito acumulado con los años y generar confusión en las operaciones diarias.

## Enfoque

En lugar de trasladar los datos de inmediato, comenzamos investigando las bases de datos existentes. En dicha investigación, dimos gran importancia a clasificar y organizar por separado los «hechos confirmados» y las «hipótesis pendientes de verificación». Verbalizamos las relaciones entre tablas y el significado de los datos contrastándolos no solo con la documentación, sino también con las operaciones reales sobre el terreno, evitando así trasladar hipótesis sin verificar a la fase de diseño. Como destino de la migración se seleccionó Google Cloud (Cloud SQL / PostgreSQL + Cloud Run), optando por un rediseño adaptado a las operaciones actuales en lugar de una simple réplica.

## Implementación

A partir de la estructura esclarecida durante la investigación, rediseñamos el esquema para permitir la gestión de nombres de personas de diversas nacionalidades. La migración no se ejecutó de una sola vez, sino de forma gradual por fases, estableciendo en cada una de ellas un sistema de doble verificación a cargo de un tercero. En cuanto a las partes que carecían de restricciones de clave foránea, se identificaron las relaciones entre los datos y se hizo visible su coherencia antes de reflejarla en los trabajos de migración.

- Origen de la migración: Múltiples bases de datos de SQL Server + FileMaker
- Destino de la migración: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Aspectos clave: Distinción entre hechos e hipótesis, rediseño del esquema compatible con nombres multinacionales, doble verificación por un tercero

## Resultados

La responsabilidad de Cor. abarcó la infraestructura de datos (migración, diseño y preparación de la base de datos). Al haber abordado el diseño tras clasificar los hechos y las hipótesis, la coherencia que antes dependía del conocimiento tácito se hizo plenamente visible. Tras completar los aproximadamente 8 meses de trabajo a nuestro cargo, entregamos los registros de decisiones arquitectónicas (ADR) y el conjunto de documentación de traspaso. Sobre la base de datos diseñada por Cor., otro equipo desarrolló la aplicación, la cual fue lanzada en septiembre de 2026 con una configuración mínima.

Como responsable de la infraestructura de datos (subcontratista secundario), Cor. migró 30 tablas y aproximadamente 5,86 millones de filas con 0 errores. Se modificó la codificación de caracteres a UTF-8 y se restablecieron 54 de las 73 restricciones de clave foránea. Asimismo, consolidamos los datos de aproximadamente 7.000 estudiantes, cerca de 4,5 millones de registros de asistencia y unas 134.000 calificaciones, y desarrollamos una aplicación de consulta de solo lectura que permite realizar búsquedas incluso con nombres multinacionales.
