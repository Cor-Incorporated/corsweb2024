---
title: "Cómo elaborar una propuesta de aprobación interna para la adopción de IA | Justificación de la relación costo-beneficio, riesgos y estimaciones"
description: "Explicamos cómo estructurar el propósito, los KPI, los costos, los riesgos y la justificación de las estimaciones necesarios para obtener la aprobación interna de la adopción de IA. Un artículo dirigido a los responsables que desean explicar la adopción de IA en su empresa."
summary: "En la documentación de propuesta para la adopción de IA, en lugar de centrarse en «qué puede hacer la IA», se debe partir del problema operativo a resolver, el alcance, los efectos esperados, los riesgos y el plazo para la toma de decisiones. Es fundamental reunir seis elementos —propósito, alcance, KPI, costos, riesgos y la siguiente decisión— y, lejos de ocultar los riesgos, mostrar cómo se gestionarán."
pubDate: 2026-06-13
updatedDate: 2026-11-15
author: "Terisuke"
category: "ai"
ctaIntent: "contract-dev"
tags: ["稟議", "費用対効果", "AI導入"]
lang: "es"
featured: false
isDraft: false
translationSourceHash: "29ef0f3e93e446d17a788bbfeed88aa5253376a2e167d514062604997ae4a760"
translatedAt: "2026-10-29T05:20:00.000Z"
translationModel: "manual-i18n-sync"
---

Lo que una solicitud de aprobación para adoptar IA debe responder primero no es la explicación técnica. Es «¿por qué hacerlo ahora?», «¿cuánto costará?» y «¿se pueden gestionar los riesgos?». Hace falta un documento que resista una decisión empresarial, no una expectativa.

> **Nota agregada el 20 de octubre de 2026**
> En septiembre de 2026, Grift finalizó el suministro de su aplicación web para el soporte de presupuestos y actualmente ha cambiado su orientación hacia una CLI de código abierto ([griftai.org](https://griftai.org)) que extrae hechos verificables del historial de Git de los ingenieros. Las menciones relativas a Grift en este artículo corresponden al contenido vigente en el momento de su publicación. Para consultas sobre presupuestos de desarrollo a medida y desarrollo de IA, las recibimos a través de nuestro [formulario de contacto](/contact?intent=contract-dev) como desarrollo de IA a medida.

La primera versión de este artículo presentaba la aplicación web de Grift para apoyar estimaciones, que se ofrecía entonces. Esa oferta terminó en septiembre de 2026. El Grift CLI actual es otra forma de oferta: ordena hechos comprobables a partir de los registros de desarrollo. Este artículo conserva la forma de pensar la aprobación y actualiza a dónde consultar ahora. El destino actual es el desarrollo de IA por encargo y el apoyo a la adopción.

La página del servicio es [Infraestructura de IA y desarrollo por encargo](/services/ai-development/).

La consulta empieza en [contacto](/contact?intent=contract-dev). Esa entrada es distinta de una prueba de Grift.

En Cor.Inc. consideramos que los documentos de solicitud para la adopción de IA no deben comenzar con «lo que la IA puede hacer». Lo primero que debe plasmarse son los desafíos operativos a resolver, el alcance, los efectos esperados, los riesgos y los plazos de decisión. En las explicaciones internas sobre la adopción de IA, también es fundamental justificar los importes y las horas de trabajo.

> **Datos objetivos en los que se fundamenta este artículo**
>
> - En la encuesta de McKinsey de 2025 (encuesta en línea del 25 de junio al 29 de julio de 2025, 1.993 respuestas en 105 países), si bien el uso de la IA se expande, la mayoría de las organizaciones aún se encuentran en fase de experimentación o piloto, y solo cerca de un tercio ha logrado escalarla.
> - En la encuesta de marzo de 2026 de la Organización para las Pequeñas y Medianas Empresas (SMRJ), la tasa de adopción de IA en las pymes fue del 20,4 %, y un 18,6 % de las empresas estaba considerando su adopción.
> - En la página de destino de [Grift](https://griftai.org), se indica que es posible explicar al cliente «por qué tiene este precio» mediante un informe comparativo entre los estándares del mercado y la propuesta propia.

## Los 6 elementos necesarios en una solicitud de aprobación interna

- Objetivo: qué desafío operativo se va a resolver.
- Alcance: quién y en qué tareas se va a utilizar.
- KPI: qué se medirá, como la reducción de tiempo, la mejora de la calidad, la reducción de consultas o la contribución a las ventas.
- Costos: separar los costos iniciales, los costos mensuales, los costos de operación y los costos de capacitación.
- Riesgos: estructurar la fuga de información, las respuestas erróneas, los permisos, los aspectos legales y la responsabilidad operativa.
- Siguiente decisión: cómo se evaluará la continuidad, detención o expansión a los 30 y 90 días.

Una solicitud que carece de estos 6 elementos no es un documento para tomar decisiones de inversión, sino un mero material explicativo sobre la IA.

## No evalúe la relación costo-beneficio solo por el «tiempo ahorrado»

El efecto de adoptar IA no se reduce únicamente al ahorro de tiempo de trabajo. La velocidad en la presentación de propuestas, la calidad en la toma de decisiones, la eliminación de la dependencia de personas específicas, la transparencia en las explicaciones a los clientes y la acumulación de conocimiento también son cruciales.

Por ejemplo, en las tareas de elaboración de presupuestos, no solo se reduce el tiempo de confección, sino que la capacidad de demostrar fundamentos basados en proyectos anteriores y precios de mercado eleva la calidad de las negociaciones comerciales. Esto también es fundamental para evitar la competencia de precios. No todo el tiempo ahorrado se convierte en menos gasto en efectivo. El esfuerzo y el coste de comprobar y operar también van en la misma tabla.

## Riesgos que deben incluirse en la solicitud y sus métodos de gestión

Cuanto más empeño pone un responsable en sacar adelante la adopción de IA, más tiende a evitar plasmar los riesgos. Sin embargo, quienes toman las decisiones detienen precisamente aquellas propuestas en las que no se vislumbran los riesgos. La gestión de la información, las respuestas erróneas, los permisos, los registros (logs), las explicaciones a los clientes y la capacitación interna deben definirse de antemano.

En la solicitud de aprobación de IA, lo importante no es ocultar los riesgos, sino mostrar cómo se van a gestionar. La política de seguridad de Cor. también expone la filosofía de operar combinando niveles de confidencialidad, herramientas de IA autorizadas, un registro de seguridad mínimo y un sistema de respuesta ante incidentes. En Cor.Inc. acompañamos el desarrollo de capacidades internas, desde la revisión de procesos hasta la construcción de un entorno interno seguro que mantiene los datos dentro de la empresa (IA local, etc.).

## Preguntas frecuentes

### P. ¿Qué es lo primero que se debe escribir en una solicitud de aprobación para adoptar IA?

En lugar de las funciones de la IA, lo primero son los desafíos operativos a resolver, el alcance, los KPI, los costos, los riesgos y los plazos de decisión.

### P. ¿Cómo se debe demostrar la relación costo-beneficio?

Estructure los KPI no solo mediante el tiempo ahorrado, sino también a través de la velocidad en las propuestas, la mejora de la calidad, la eliminación de la dependencia de personas específicas, la reducción de consultas y la transparencia en las explicaciones a los clientes.

### P. ¿Qué se necesita para justificar los fundamentos de un presupuesto?

Se requiere documentación que organice los requisitos funcionales, el desglose de horas de trabajo, proyectos similares, precios de mercado, la trayectoria del equipo y los factores de riesgo, de modo que pueda explicar por qué se alcanza dicho importe.

## Materiales de referencia

Las cifras se basan en materiales públicos verificados a fecha del 20 de junio de 2026.

- [McKinsey: The State of AI: Global Survey 2025](https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai-2025): encuesta en línea del 25 de junio al 29 de julio de 2025. 1.993 respuestas en 105 países. El 88 % utiliza IA con regularidad en al menos una tarea, cerca de un tercio la escala, el 23 % escala agentes de IA y el 39 % se encuentra en fase de experimentación.
- [SMRJ: Encuesta sobre la situación del uso y aprovechamiento de la IA y afines en las pymes (marzo de 2026)](https://www.smrj.go.jp/research_case/questionnaire/fbrion0000002pjw-att/202603_AI_point.pdf): tasa de adopción de IA en pymes del 20,4 %, consideración de adopción del 18,6 %, uso de IA generativa en el 82,6 % de las empresas con IA ya adoptada, y la mayor adopción se concentró en los departamentos de administración y gestión general.
- [Página de destino de Grift](https://griftai.org/): en la página de entonces se confirmó el cotejo del historial de GitHub con los precios de mercado, entrevistas asistidas por IA de 5 a 10 sesiones, informes comparativos y estudios de mercado que entonces estaban en versión alfa. No describe la oferta actual.
- [Sitio web de Cor.: Seguridad](https://cor-jp.com/security/): se confirmó el enfoque *local-first*, el registro mínimo, los niveles de confidencialidad, la política de uso de IA y el ISMS (con certificación obtenida en noviembre de 2026; alcance: «Desarrollo y operación de software por encargo»).
