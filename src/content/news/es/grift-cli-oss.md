---
title: "Publicamos «Grift CLI» como código abierto (OSS): extrae hechos verificables a partir del historial de Git"
description: "Publicamos «Grift CLI», la herramienta de línea de comandos de nuestro producto propio Grift, como OSS bajo licencia MIT en PyPI y GitHub. No asigna puntuaciones ni clasificaciones, y cualquier persona que lo ejecute obtendrá exactamente el mismo resultado."
publishedAt: 2026-10-20
category: "update"
tags: ["Grift", "OSS", "Producto"]
source: "Grift"
isDraft: false
featured: true
lang: "es"
translationSourceHash: "9c2b2b110c98040fbc700d3fa78c30164cc3228053eb7814be57582857e44e61"
translatedAt: "2026-12-06T11:44:59.090Z"
translationModel: "gemini-3.8-flash"
---

## Lanzamiento de Grift CLI

Cor.Inc. ha publicado «Grift CLI», la herramienta de línea de comandos de su producto propio «Grift», como software de código abierto (OSS) bajo la licencia MIT. El 8 de septiembre de 2026 publicamos la versión v0.7.2 en PyPI.

Grift CLI es una herramienta para extraer «hechos verificables (valores de inspección)» a partir del historial de Git de un ingeniero.

## Tres compromisos

- No asigna puntuaciones: No emitimos puntuaciones compuestas, clasificaciones ni resultados de aprobado/suspenso. A cada valor numérico le asignamos siempre su numerador y denominador.
- El mismo resultado cada vez: Dado que no utilizamos IA (LLM) para la medición, cualquier persona obtendrá las mismas cifras si ejecuta la herramienta sobre el mismo repositorio y la misma versión. Los informes guardados se pueden volver a calcular y verificar con `grift verify`.
- No se envía a ningún sitio: Funciona exclusivamente en su ordenador local. La decisión de compartirlo o no corresponde únicamente a la propia persona.

## Cómo utilizarlo

En un entorno con Python 3.11 o superior, puede comenzar con el siguiente comando:

```bash
pipx install grift-cli
cd your-repo
grift report
grift verify
```

- GitHub: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- PyPI: [pypi.org/project/grift-cli](https://pypi.org/project/grift-cli/)

## Cambio de rumbo

Grift comenzó en febrero de 2026 como una aplicación web destinada a respaldar la elaboración de presupuestos para el desarrollo por contrato. En agosto de 2026 se extrajo la parte de medición en forma de CLI, y en septiembre se dio por finalizada la oferta de la antigua aplicación web. Los planes que habíamos anunciado anteriormente, como Team Beta, se retiraron en octubre de 2026.

Actualmente, aceptamos consultas para implementaciones piloto destinadas a que los comerciales de agencias de empleo y de servicios de ingeniería de sistemas (SES) puedan comunicar los motivos de sus recomendaciones con respaldo fáctico, o bien para que los responsables de contratación de empresas con desarrollo propio puedan verificar qué tipo de trabajo ha realizado un candidato a partir de los registros compartidos por la propia persona. Para obtener más detalles, consulte la [página de casos de éxito de Grift](/works/grift).
