---
title: "Migración de los datos centrales de un centro de formación profesional: gestión y traspaso de la plataforma de datos"
description: "En la migración de los datos centrales de un centro de formación profesional, nos encargamos de la plataforma de datos durante unos ocho meses bajo la empresa desarrolladora principal."
category: "ai-contract"
tags: ["Migración a la nube", "Sistema central", "PostgreSQL", "Migración de datos"]
publishedAt: 2026-07-02
updatedAt: 2026-12-06
summary: "Como subcontratista de segundo nivel, nos encargamos de migrar, diseñar y preparar las bases de datos durante unos ocho meses. Empezamos distinguiendo hechos de hipótesis y migramos los datos a la nube."
securityNote: "Debido a un acuerdo de confidencialidad (NDA), la información que pueda identificar al cliente o al sistema se presenta de forma anonimizada."
isDraft: false
featured: false
lang: "es"
translationSourceHash: "34dc08cc30b5265ce8c7b5a895e616381ceefd66f400452da73ef5155d775d9d"
translatedAt: "2026-10-23T06:30:49.295Z"
translationModel: "gemini-3.8-flash"
---

## Desafíos

El proyecto de un centro de formación profesional empezó con una consulta sobre renovar el sistema académico y usar IA. Los datos de muchos años estaban repartidos entre varias bases de SQL Server, FileMaker y macros de Excel. No se habían definido restricciones de clave externa, y la coherencia se mantenía desde la aplicación. Cor. consideró que trasladar los datos sin más podía perder el conocimiento tácito acumulado durante años y causar confusión en el trabajo.

## Enfoque

En lugar de migrar los datos de forma inmediata, comenzamos por investigar a fondo las bases de datos existentes. Durante la investigación, dimos gran importancia a clasificar y distinguir los "hechos confirmados" de las "hipótesis que requerían verificación". Definimos y verbalizamos las relaciones entre tablas y el significado de los datos, contrastándolos no solo con la documentación, sino también con la operativa real en el lugar de trabajo, para evitar trasladar hipótesis no confirmadas a la fase de diseño. Como destino de la migración se seleccionó Google Cloud (Cloud SQL / PostgreSQL + Cloud Run), optando no por una simple réplica, sino por un rediseño adaptado a las operaciones actuales.

## Implementación

A partir de la estructura esclarecida en la investigación, rediseñamos el esquema para permitir la gestión de nombres multinacionales. La migración no se realizó de una sola vez, sino que se avanzó por etapas, estableciendo en cada una de ellas un sistema de doble verificación por parte de terceros. Respecto a las partes que carecían de restricciones de clave externa, se identificaron exhaustivamente las relaciones entre los datos y se visibilizó su coherencia antes de reflejarla en las tareas de migración.

- Origen de la migración: Varias bases de datos de SQL Server + FileMaker
- Destino de la migración: Google Cloud (Cloud SQL / PostgreSQL + Cloud Run)
- Medidas destacadas: Clasificación entre hechos e hipótesis, rediseño del esquema compatible con nombres multinacionales, doble verificación por terceros

## Resultados

Cor. se encargó de la plataforma de datos (migración, diseño y preparación). Al separar los hechos de las hipótesis antes del diseño, hicimos explícita la coherencia que antes dependía del conocimiento tácito. Al terminar unos ocho meses de trabajo, entregamos los registros de decisiones de arquitectura (ADR) y la documentación completa para el traspaso. Otro equipo desarrolló la aplicación sobre la base de datos diseñada por Cor. y en septiembre de 2026 se publicó una versión mínima.

Como subcontratista de segundo nivel responsable de la plataforma de datos, Cor. migró 30 tablas y aproximadamente 5,86 millones de filas con cero errores. Cambiamos la codificación a UTF-8 y recuperamos 54 de las 73 restricciones de clave externa. Integramos datos de aproximadamente 7.000 estudiantes, 4,5 millones de registros de asistencia y 134.000 calificaciones. También creamos una aplicación de consulta de solo lectura que permite buscar nombres de distintos países.
