---
title: "Por qué las estimaciones en desarrollo de IA y por encargo dependen de las personas: cómo transformar los fundamentos en activos de la empresa"
description: "Explicamos por qué las estimaciones en el desarrollo por encargo varían según la persona y cómo crear fundamentos explicables conservando el desglose de horas de trabajo y las premisas. La aplicación web de soporte para estimaciones finalizó su disponibilidad en septiembre de 2026. Las consultas actuales corresponden a servicios de desarrollo por encargo e implementación de IA."
summary: "Las estimaciones en el desarrollo por encargo dependen de las personas porque la información necesaria está dispersa entre proyectos anteriores, la memoria del equipo comercial y la experiencia de los responsables. Si se estructura la información de cada proyecto y se registra con cada estimación, los fundamentos pueden reutilizarse como activos de la empresa en futuros proyectos. Las menciones a la aplicación web de soporte para estimaciones se mantienen como testimonio del contenido publicado en su momento."
pubDate: 2026-06-20
updatedDate: 2026-10-29
author: "Terisuke"
category: "engineering"
ctaIntent: "contract-dev"
tags: ["見積もり", "受託開発", "Grift", "ナレッジ"]
lang: "es"
featured: false
isDraft: false
translationSourceHash: "54fd9961a8e3adc315fd55d633d30e2c5122cbfb1084b183e011211a3063db2f"
translatedAt: "2026-12-06T11:39:52.170Z"
translationModel: "gemini-3.8-flash"
---

¿Por qué las estimaciones en el desarrollo por encargo dependen tanto de personas específicas? La razón es simple: la información necesaria para estimar está dispersa entre proyectos anteriores, GitHub, horas de trabajo, riesgos, la memoria del equipo comercial y la experiencia de los responsables. Si esto permanece únicamente en la cabeza de las personas, la calidad de las propuestas del equipo no será estable.

> **Nota agregada el 20 de octubre de 2026**
> Grift finalizó la oferta de su aplicación web de soporte de estimaciones en septiembre de 2026 y actualmente ha cambiado su enfoque hacia una CLI de código abierto ([griftai.org](https://griftai.org)) que extrae hechos verificables del historial de git de los ingenieros. Las menciones a Grift en este artículo corresponden al contenido de la fecha de su publicación. Para consultas sobre estimaciones para desarrollo por encargo o desarrollo con IA, las recibimos como desarrollo por encargo de IA a través de nuestra página de [contacto](/contact?intent=contract-dev).

En la primera edición de este artículo, se presentaba la aplicación web de soporte de estimaciones de Grift que se ofrecía en aquel momento. Dicho servicio finalizó en septiembre de 2026. La CLI actual de Grift es una modalidad de provisión diferente que organiza los hechos confirmables a partir de los registros de desarrollo. En este artículo conservamos la visión sobre las estimaciones y actualizamos las vías de contacto actuales. El canal de consulta actual es el desarrollo por encargo y el soporte de adopción de IA.

La página del servicio es [Construcción de infraestructura de IA y desarrollo de IA por encargo](/services/ai-development/).

Las consultas se gestionan a través de [contacto](/contact?intent=contract-dev). Es un punto de entrada diferente a las consultas sobre la adopción de prueba de Grift.

En Cor.Inc., consideramos que una estimación no es un simple cálculo monetario, sino la construcción de confianza con el cliente. No se trata de si es barato o caro, sino de si se puede explicar "por qué cuesta este monto". Si no se puede responder a esto, las negociaciones comerciales se reducen a un regateo de precios.

> **Datos objetivos en los que se basó este artículo**
> - En la LP de Grift en el momento de la publicación, se explicaba que contrastaba el historial de GitHub con los precios de mercado, estructuraba especificaciones mediante entre 5 y 10 sesiones de consultas con IA y generaba informes comparativos entre los estándares del mercado y las propuestas propias.
> - En GitHub Octoverse 2025, se señala que la IA generativa se está estandarizando en el desarrollo, y que la IA, los agentes y los lenguajes tipados están generando la mayor transformación en el desarrollo en más de una década. El periodo "2025" del informe abarca del 1 de septiembre de 2024 al 31 de agosto de 2025. Los desarrolladores se refieren a personas con una cuenta de GitHub, y las métricas corresponden a actividad pública salvo que se indique lo contrario.
> - Al momento de la publicación, en la página de proyectos de Cor., Grift se posicionaba como una "plataforma propia de estimación y evaluación con IA que genera estimaciones de referencia explicables a partir del historial de GitHub y los precios de mercado".

## Las 3 causas por las que las estimaciones se vuelven personalistas

- Es difícil buscar proyectos pasados y, aunque existan casos similares, solo permanecen en la memoria de alguien.
- El desglose entre frontend, backend, infraestructura, gestión de proyectos (PM) y pruebas es difuso, por lo que no se puede justificar la base de las horas de trabajo.
- Las especificaciones no confirmadas, las integraciones externas, el número de revisiones y los retrasos de confirmación por parte del cliente no se incluyen en la estimación, por lo que los riesgos no se reflejan en el precio.

En este estado, una empresa se vuelve incapaz de hacer propuestas sin sus veteranos. Aunque aumenten los contratos adjudicados, si los responsables de las estimaciones no dan abasto, el crecimiento se detendrá.

## Cómo transformar la justificación en un activo de la empresa

Para convertir las estimaciones en un activo de la empresa, es necesario estructurar la información de cada proyecto. Si cada vez que se realiza una estimación se registra el resumen del proyecto, los requisitos funcionales, los requisitos no funcionales, el desglose de horas, los riesgos, los proyectos similares, el código implementado y las explicaciones para el cliente, se podrán reutilizar en el siguiente proyecto.

El papel de la IA no es decidir el monto, sino organizar la información dispersa y ofrecer los elementos para que los humanos puedan juzgar. La decisión final debe tomarla una persona.

## Lo que se buscaba con Grift

Lo que buscaba Grift en el momento de su publicación no era reemplazar a los responsables de las estimaciones, sino convertir la justificación de la estimación en un activo de la empresa y crear una condición en la que se pudiera explicar al cliente.

En concreto, el plan era analizar la velocidad de desarrollo del equipo a partir de su historial en GitHub, contrastarla con los precios de mercado y generar un informe con el desglose de horas de trabajo para cada proyecto. El objetivo era que el equipo de desarrollo por encargo pudiera explicar, no de forma intuitiva, sino con base en: "bajo estas condiciones, este es el monto".

## Preguntas frecuentes

### P. ¿Grift es una herramienta que determina automáticamente el monto de la estimación?

R. En el momento de su publicación, Grift no era una herramienta para determinar automáticamente un monto definitivo, sino para crear estimaciones de referencia y materiales explicativos a partir de consultas con IA, el historial de GitHub y los precios de mercado. Grift finalizó la oferta de su aplicación web de soporte de estimaciones en septiembre de 2026 y actualmente es una CLI de código abierto que extrae hechos verificables del historial de git de los ingenieros.

### P. ¿Cuáles son los beneficios de usarlo en un equipo de desarrollo por encargo?

R. Los beneficios señalados al momento de su publicación eran reducir la variabilidad de las estimaciones entre distintos responsables, reutilizar proyectos anteriores y el historial de desarrollo, y facilitar la explicación de los fundamentos del precio a los clientes.

### P. ¿Se puede dejar la estimación en manos de la IA?

R. La organización preliminar y la generación de documentación de soporte se pueden delegar en la IA, pero el monto final, la evaluación de riesgos y los ajustes basados en la relación con el cliente deben ser realizados por humanos.

## Materiales de referencia

- [LP de Grift](https://griftai.org/): En la LP en el momento de la publicación, se confirmaron el contraste entre el historial de GitHub y los precios de mercado, entre 5 y 10 sesiones de consultas con IA, los informes comparativos y los estudios de mercado de la versión alfa en aquel momento, entre otros.
- [GitHub Octoverse 2025](https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/): El periodo evaluado es del 1 de septiembre de 2024 al 31 de agosto de 2025. La población comprende desarrolladores con cuenta en GitHub, y las métricas son de actividad pública salvo que se indique lo contrario. El 80% de los nuevos desarrolladores utilizó Copilot en su primera semana. TypeScript se convirtió en el lenguaje más utilizado en GitHub.
- [Sitio web de Cor.: Casos de éxito y proyectos](https://cor-jp.com/works/): Se confirmaron Engineer Cafe Navigator, Grift, AI SaaS, migración de bases de datos centrales heredadas, IA para arquitectura, entre otros.
- [Sitio web de Cor.: AI × CO-CREATION / Resumen del negocio](https://cor-jp.com/): Se confirmaron las áreas de negocio de Cor., Grift, LLM locales e IA segura, desarrollo impulsado por IA y el mensaje de cocreación.
