---
title: "Cómo elaborar una propuesta de aprobación interna para la adopción de IA | Explicación de la rentabilidad, los riesgos y la justificación del presupuesto"
description: "Explicamos cómo estructurar el propósito, los KPI, los costos, los riesgos y la base de las estimaciones presupuestarias necesarias para que se apruebe internamente la adopción de IA. Un artículo dirigido a los responsables que necesitan justificar la adopción de IA en su empresa."
summary: "El documento de aprobación interna para la adopción de IA no debe centrarse en «lo que la IA puede hacer», sino comenzar por el problema de negocio a resolver, el alcance objetivo, los beneficios esperados, los riesgos y el plazo para la toma de decisiones. Es fundamental estructurar los seis elementos clave: propósito, alcance, KPI, costos, riesgos y el siguiente punto de decisión, mostrando cómo se gestionarán los riesgos en lugar de ocultarlos. La mención sobre la aplicación web de asistencia para presupuestos se conserva tal como estaba en el momento de su publicación original."
pubDate: 2026-06-13
updatedDate: 2026-11-15
author: "Terisuke"
category: "ai"
ctaIntent: "contract-dev"
tags: ["稟議", "費用対効果", "AI導入"]
lang: "es"
featured: false
isDraft: false
translationSourceHash: "7fd35fdce81f6ec0dfbb0dd3ac258d5d27ba885b7ffab2c834d2d7e1ce71f7cb"
translatedAt: "2026-12-06T11:39:41.240Z"
translationModel: "gemini-3.8-flash"
---

Lo primero a lo que se debe responder en una solicitud de aprobación interna (ringi) para la adopción de IA no es a la explicación técnica. Es a: «¿Por qué hacerlo ahora?», «¿Cuánto costará?» y «¿Se pueden gestionar los riesgos?». No se necesita entusiasmo infundado, sino documentación capaz de resistir el juicio empresarial.

> **Nota adicional del 20 de octubre de 2026**
> En septiembre de 2026, Grift finalizó la oferta de su aplicación web de asistencia para estimaciones y actualmente ha cambiado su rumbo hacia una CLI de código abierto (OSS) ([griftai.org](https://griftai.org)) que extrae hechos verificables del historial de Git de los ingenieros. Las menciones a Grift en este artículo corresponden al contenido en el momento de su publicación. Las consultas sobre estimaciones para desarrollo por encargo y desarrollo de IA se atienden a través de [Contacto](/contact?intent=contract-dev) como desarrollo de IA por encargo.

En la primera edición de este artículo se presentaba la aplicación web de asistencia para estimaciones de Grift que se ofrecía en aquel momento. Dicho servicio finalizó en septiembre de 2026. La CLI de Grift actual es una modalidad de entrega diferente que organiza hechos verificables a partir de los registros de desarrollo. En este artículo mantenemos el enfoque conceptual para las solicitudes de aprobación interna y actualizamos las vías de consulta actuales. Las consultas actuales se dirigen a servicios de desarrollo de IA por encargo y soporte para su adopción.

La página del servicio es [Construcción de infraestructura de IA y desarrollo de IA por encargo](/services/ai-development/).

Las consultas se gestionan a través de [Contacto](/contact?intent=contract-dev). Es un punto de acceso independiente de las consultas sobre la adopción de prueba de Grift.

En Cor.Inc. consideramos que la documentación para la solicitud de aprobación interna de la adopción de IA no debe comenzar con «Qué se puede hacer con la IA». Lo primero que se debe redactar es el problema de negocio que se resolverá, el alcance, los efectos previstos, los riesgos y el plazo para la toma de decisiones. En las explicaciones internas para la adopción de IA, también es fundamental respaldar los importes y las horas de trabajo estimadas.

> **Datos objetivos tomados como premisa en este artículo**
>
> - En la encuesta de McKinsey de 2025 (del 25 de junio al 29 de julio de 2025, 1993 encuestados de 105 países; encuesta en línea), si bien el uso de la IA se está expandiendo, muchas organizaciones todavía se encuentran en fase de experimentación o piloto, y solo alrededor de un tercio ha logrado escalar.
> - En la encuesta de marzo de 2026 de SMRJ (Organización de Pymes y Apoyo Regional de Japón), la tasa de adopción de IA en las pymes fue del 20,4 %, y las empresas que consideraban su adopción representaban el 18,6 %.
> - En la landing page de [Grift](https://griftai.org) al momento de su publicación, se indicaba que era posible explicar a los clientes «Por qué este precio» mediante informes comparativos entre el estándar del mercado y las propuestas internas. Esto no significa que la landing page actual explique las funciones de estimación.

## Los 6 elementos necesarios en la documentación de aprobación interna

- Objetivo: Qué problema de negocio se va a resolver.
- Alcance: Quién y en qué tareas se utilizará.
- KPI: Qué se medirá, como tiempo ahorrado, mejora de calidad, reducción de consultas o contribución a los ingresos.
- Costes: Desglosar costes iniciales, costes mensuales, costes de operación y costes de capacitación.
- Riesgos: Organizar fugas de información, respuestas erróneas, permisos, aspectos legales y responsabilidades operativas.
- Siguiente decisión: Cómo se juzgará la continuidad, interrupción o ampliación tras 30 y 90 días.

Una solicitud de aprobación que carezca de estos seis elementos no es un documento para la decisión de inversión, sino un mero material explicativo de la IA.

## No evalúe la rentabilidad únicamente por el «tiempo ahorrado»

El efecto de adoptar IA no radica solo en la reducción de las horas de trabajo. También son importantes la velocidad de las propuestas, la calidad del juicio, la eliminación de la dependencia de personas específicas, la transparencia en las explicaciones a los clientes y la acumulación de conocimiento.

Por ejemplo, en las tareas de estimación, no solo se reduce el tiempo de elaboración, sino que el poder mostrar fundamentos basados en proyectos anteriores y precios de mercado eleva la calidad de las negociaciones comerciales. Esto también es crucial para evitar guerras de precios. No todo el tiempo ahorrado se traduce necesariamente en una reducción de los desembolsos de efectivo. Las horas de trabajo y los costes dedicados a la verificación y la operación también deben incluirse en la misma tabla.

## Riesgos a incluir en la solicitud de aprobación y sus métodos de gestión

Cuanto más empeño tiene un responsable en lograr la aprobación de la adopción de IA, menos desea redactar los riesgos. Sin embargo, quienes toman las decisiones detienen con mayor probabilidad aquellas propuestas cuyos riesgos no son visibles. Se debe plasmar primero la gestión de la información, las respuestas erróneas, los permisos, los registros (logs), las explicaciones a los clientes y la capacitación interna.

En una solicitud de aprobación para la adopción de IA, la clave no es ocultar los riesgos, sino demostrar cómo se gestionarán. En la política de seguridad de Cor., también se plantea el enfoque de operar combinando niveles de confidencialidad, herramientas de IA aprobadas, registros de seguridad mínimos y una estructura de respuesta a incidentes. En Cor.Inc., como soporte a la internalización, acompañamos desde la revisión de los procesos operativos hasta la construcción de entornos internos seguros que no transfieren datos al exterior (como IA local).

## Preguntas frecuentes

### P. ¿Qué es lo primero que se debe escribir en una solicitud de aprobación para adoptar IA?

No son las funciones de la IA, sino el problema de negocio a resolver, el alcance, los KPI, los costes, los riesgos y el plazo para la toma de decisiones.

### P. ¿Cómo se debe demostrar la rentabilidad?

No solo mediante el tiempo ahorrado, sino organizando como KPI aspectos como la velocidad de las propuestas, la mejora de calidad, la eliminación de la dependencia de personas específicas, la reducción de consultas y la transparencia en las explicaciones al cliente.

### P. ¿Qué se necesita para fundamentar una estimación?

Se requiere documentación capaz de explicar por qué se llega a ese importe, organizando los requisitos funcionales, el desglose de horas de trabajo, proyectos similares, precios de mercado, el historial de resultados del equipo y los factores de riesgo.

## Materiales de referencia

Las cifras se basan en materiales públicos verificados a fecha del 20 de junio de 2026.

- [McKinsey: The State of AI: Global Survey 2025](https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai-2025) - Encuesta en línea del 25 de junio al 29 de julio de 2025. 1993 encuestados en 105 países. El 88 % utiliza IA de forma habitual en al menos una tarea, cerca de un tercio ha escalado, el 23 % ha escalado agentes de IA y el 39 % se encuentra en fase de experimentación.
- [SMRJ: Encuesta sobre la situación real de la utilización de IA y tecnologías afines en pequeñas y medianas empresas (marzo de 2026)](https://www.smrj.go.jp/research_case/questionnaire/fbrion0000002pjw-att/202603_AI_point.pdf) - Tasa de adopción de IA en pymes del 20,4 %, consideración de adopción del 18,6 %, uso de IA generativa en empresas que ya han adoptado IA del 82,6 %; el área con mayor adopción fueron los departamentos de asuntos generales y administración.
- [LP de Grift](https://griftai.org/) - Se verificó en la LP al momento de su publicación la contrastación de resultados de GitHub con precios de mercado, 5 a 10 sesiones de entrevistas con IA, informes comparativos y estudios de mercado que en aquel momento estaban en fase alfa. No describe la modalidad de oferta actual.
- [Sitio web de Cor.: Seguridad](https://cor-jp.com/security/) - Se verificaron el enfoque "local-first", registros mínimos, niveles de confidencialidad, política de uso de IA e ISMS (certificación obtenida en noviembre de 2026; el alcance es «Desarrollo de software por encargo y operación»).
