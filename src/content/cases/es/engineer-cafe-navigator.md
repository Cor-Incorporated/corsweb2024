---
title: "Engineer Cafe Navigator — Caso de éxito en OSS: soporte de recepción mediante IA de voz multilingüe"
description: "Presentamos el caso de desarrollo de un agente de recepción con IA de voz multilingüe para el Engineer Cafe de la ciudad de Fukuoka, implementado con una arquitectura multiagente y publicado como código abierto (OSS)."
category: "ai-contract"
tags: ["IA de voz", "Multiagente", "RAG", "OSS", "Soporte multilingüe"]
publishedAt: 2026-07-02
updatedAt: 2026-10-23
summary: "Desarrollamos un agente de IA de voz multilingüe con arquitectura multiagente para atender la recepción del Engineer Cafe de la ciudad de Fukuoka, publicado como OSS bajo la licencia ISC."
isDraft: false
featured: true
lang: "es"
translationSourceHash: "919e45d17fcb09829d8609ebe6ca300f7081caed88e0dacdae69c5ea3d8854b0"
translatedAt: "2026-12-06T11:43:35.304Z"
translationModel: "gemini-3.8-flash"
---

## El desafío

El Engineer Cafe de la ciudad de Fukuoka recibe a una gran variedad de visitantes, tanto de Japón como del extranjero. Las consultas abarcan un amplio abanico de temas —como horarios de apertura, instalaciones e información sobre eventos—, y la atención a visitantes internacionales es una tarea cotidiana. Aunque se consideraba prioritario que el personal siguiera respondiendo a cada persona con atención y esmero, la carga acumulada de atender a los nuevos visitantes era cada vez mayor, lo que generaba el problema de que los propios usuarios no pudieran acceder de inmediato a la información que buscaban.

## El enfoque

En Cor., decidimos desde el principio no adoptar una arquitectura que se limitara a enviar la pregunta tal cual a un único LLM para devolver una respuesta. El diseño divide agentes especializados según su función —como orientación general, horarios de atención, eventos o memoria de conversación— y sitúa un componente de enrutamiento que los coordina. Consideramos que, al evitar delegar la respuesta por completo y optar por una estructura donde sea posible rastrear qué agente tomó cada decisión y de qué manera, podríamos perfeccionar tanto la precisión de la información como el soporte multilingüe. Asimismo, con el propósito de devolver a la sociedad los mecanismos perfeccionados a través del uso real, establecimos la política de publicarlo como software de código abierto (OSS) bajo la licencia ISC.

## Implementación

El frontend se desarrolló con Next.js 15, ofreciendo una interfaz de usuario de tipo quiosco con un personaje 3D en formato VRM. El backend cuenta con una arquitectura multiagente basada en LangGraph Supervisor, en la que colabora un conjunto de agentes especializados en tareas como enrutamiento, información de las instalaciones, horarios de atención, eventos y memoria de conversación. Para la base de datos se adoptó Supabase (PostgreSQL + pgvector), diseñando un sistema de RAG multilingüe (un mecanismo que permite a la IA consultar documentos internos, entre otros) que permite utilizar la base de conocimientos en japonés directamente para consultas en otros idiomas. El reconocimiento y la síntesis de voz se implementaron con Google Cloud. En cuanto a la calidad, se establecieron filtros de evaluación mediante RAGAS (un marco de evaluación de la calidad de respuestas RAG) y el desarrollo avanzó registrando los ADR (registros de decisiones de arquitectura). También se trabajó en el diseño de la memoria conversacional tanto a corto como a largo plazo.

- Repositorio: [github.com/terisuke/engineer-cafe-navigator](https://github.com/terisuke/engineer-cafe-navigator)
- Arquitectura: Next.js 15 + LangGraph Supervisor + Supabase (pgvector) + Google Cloud STT/TTS
- Garantía de calidad: Filtros de evaluación con RAGAS, desarrollo guiado por ADR

## Resultados

Gracias a Engineer Cafe Navigator, los visitantes ahora pueden consultar en múltiples idiomas sobre la guía de las instalaciones, los horarios de atención y la información de los eventos. El proyecto cuenta con una escala de 182.368 líneas, 1.506 commits y 8 contribuidores (incluido el personal oficial del Engineer Cafe, mediciones reales de Git a junio de 2026), de los cuales la tasa de contribución de Cor. es del 87,7% (medición real de Git). Al publicarse como OSS, se ha consolidado una estructura en la que las mejoras continúan, involucrando también a la comunidad. Consideramos que haber construido una arquitectura de producción que integra el enrutamiento, la recuperación y la evaluación —en lugar de conformarse simplemente con hacer que algo funcione— es lo que hace posible su funcionamiento estable en la actualidad.
