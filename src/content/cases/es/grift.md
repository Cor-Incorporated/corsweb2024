---
title: "Grift: el OSS que extrae hechos verificables del historial de git"
description: "Grift es un producto propio que extrae del historial de git de los ingenieros hechos verificables (valores de inspección) en lugar de puntuaciones. Presentamos el trasfondo y el diseño detrás del cambio de rumbo desde una aplicación web de estimaciones hacia una CLI de código abierto (OSS) y el soporte para recomendaciones orientado a agencias de colocación y empresas de SES."
category: "grift"
tags: ["Grift", "OSS", "CLI", "git", "Agencias de empleo", "SES", "Contratación"]
publishedAt: 2026-06-30
updatedAt: 2026-10-31
summary: "Grift es un producto propio que extrae «hechos verificables» del historial de git de los ingenieros. No asigna puntuaciones ni clasificaciones. Al no utilizar IA (LLM) para la medición, produce los mismos resultados sin importar quién lo ejecute, lo que permite a quien los recibe verificar los cálculos. La CLI está publicada como OSS bajo la licencia MIT."
isDraft: false
featured: true
lang: "es"
translationSourceHash: "92d26c78e71f85ffc2d99e813ff8a5bfbf74831b58fad124e71123235dc972f6"
translatedAt: "2026-12-06T11:44:15.214Z"
translationModel: "gemini-3.8-flash"
---

<!--
執筆ガイドライン（terisuke向け）:
本文は以下の4見出しで構成してください。各 ## はそのまま記事内に表示されます。
  ## 課題      — 顧客が抱えていた問題・背景
  ## アプローチ — どう考え、どんな方針で臨んだか
  ## 実装      — 実際に作ったもの・技術的なポイント
  ## 成果      — 結果・効果（数値があれば具体的に。NDA案件は抽象化し securityNote を設定）
NDA・機密案件では具体名や数値をぼかし、frontmatter の securityNote を有効化してください。
2026-10-20: 見積支援Webアプリ時代の本文を、CLI への方針転換後の内容に書き換えた（ADR-0022）。
2026-10-25: 観測の層を report-v2（作業領域・変更リズム・検証の形・役割）と grift project / align まで広げ、サイトの訳語と CLI の語の対応表を置いた。
2026-10-26: 「実装」に TEP の 4 つの段階の平易な説明と、griftai.org の TEP ページへのリンクを足した。
2026-10-27: 0.9.0 のレポートの形（先頭の進め方の文と面談の問い、本人の同意の条件、観点の呼び名）と、0.9.0 の公開を足した。
2026-10-28: 0.9.1 の公開を「成果」に足した（日付は PyPI に上げた日。#446 の手順で確かめる）。
2026-10-30: 0.9.2 の変更（Docker で実行、grift update、grift contribute の同意後の表示、リポジトリの文脈の年とタグの頻度）を「実装」と「成果」に足した。0.9.2 は 2026-10-31 に PyPI へ公開（Release v0.9.2）。2026-10-31 に公開日を「成果」に足した。同日、release/v0.9.2 の CHANGELOG（c7e2a6e）と突き合わせ、grift update・grift contribute・文脈の表示の書き方を CHANGELOG と docs/usage.md に揃え、定義の版が変わったことを「成果」に足した。
-->

## Desafíos

Al recomendar candidatos a las empresas, los responsables comerciales de agencias de colocación y de SES necesitan explicar por qué sugieren a esa persona en particular. Sin embargo, en la práctica casi todo el material del que disponen se limita al currículum y a las impresiones de la entrevista. Aunque el currículum indique «5 años de Java», eso no permite transmitir el contenido real del trabajo: qué tipo de modificaciones llevó a cabo la persona ni cómo las fue verificando.

Por otra parte, métricas de «volumen de actividad» como la gráfica de contribuciones de GitHub o el recuento de commits pueden inflarse hoy con facilidad mediante agentes e IA generativa. La abundancia de cantidad ha dejado de servir como base creíble para una recomendación. Con todo, si se intenta resumir la información en una sola puntuación, se pierde la noción de qué se midió, en qué periodo y sobre qué población base, convirtiéndose en una simple herramienta de criba. Faltaban «pruebas verificables» tanto para quien recomienda como para quien es recomendado.

## Enfoque

Grift nació en febrero de 2026 como una aplicación web para respaldar las estimaciones en proyectos de desarrollo por encargo. Mientras explorábamos en qué fundamentar esas estimaciones, advertimos que la evidencia más sólida era el propio historial de git acumulado por los ingenieros. Por ello, en agosto de 2026 separamos la parte de medición para convertirla en una herramienta de línea de comandos. En septiembre dejamos de ofrecer la antigua aplicación web y reorientamos el rumbo hacia el respaldo de la actividad comercial de agencias de colocación y empresas de SES.

En el diseño establecimos de antemano tres compromisos:

- No convertir en puntuaciones: lo que se emite son valores de inspección y quien juzga es una persona. No se generan puntuaciones compuestas, clasificaciones, decisiones de aprobado/reprobado ni niveles, y a cada cifra se le añaden siempre numerador y denominador.
- Mismo resultado en cada ejecución: no se utiliza IA (LLM) en la medición. Con el mismo repositorio y la misma versión, cualquier persona que lo ejecute obtendrá exactamente las mismas cifras.
- No se envía a ningún sitio: funciona exclusivamente en el PC local. La propia persona decide si comparte los datos y qué repositorios incluye.

Asimismo, definimos una norma de uso en 7 cláusulas —que incluye principios como «no interpretar la ausencia como algo negativo», «no hacer cribas basándose solo en cifras» y «no medir a terceros sin su consentimiento»—, con la regla de que cualquier uso que las incumpla no podrá denominarse con el nombre del método (TEP: Technical Evidence Pipeline).

## Implementación

Grift CLI extrae observaciones como las siguientes a partir únicamente del historial de git:

- Distinción de autoría: clasifica de quién es el trabajo en 11 categorías, entre ellas commits propios del autor, trabajo de otros, bots, artefactos de proveedores/generados e historiales heredados de bifurcaciones (forks).
- Tasa de modificación conjunta de pruebas: porcentaje de commits en los que se modificaron pruebas en el mismo commit que el código de producción.
- Tasa de retrabajo y retoque: porcentaje de correcciones o retoques reiterados sobre los archivos tocados recientemente (se registra como una tendencia; no se utiliza para determinar aprobados o reprobados).
- Contexto del repositorio: días de actividad real, número de personas implicadas y cuota del autor principal, porcentaje de cambios tramitados mediante revisión de código, entre otros.

En `report-v2`, añadido en la v0.6, se sumó una capa adicional para observar la forma de trabajar de un ingeniero individual. Todas las métricas van acompañadas de numerador y denominador, y no constituyen una evaluación del puesto o la capacidad:

- Áreas de trabajo (`surface_profile`): número de cambios realizados en cada uno de 11 ámbitos: test / docs / CI/CD / platform / data / observability / frontend / backend / config / generados o proveedores / otros.
- Ritmo de cambios (`change_rhythm`): días en los que se enviaron cambios dentro de los últimos 180 días y el intervalo entre envíos (mediana y percentil 90, porcentaje con continuidad en menos de 2 días y porcentaje con pausas de 30 días o más). No mide horas de trabajo ni motivación.
- Forma de verificación (`verification_profile`): proporción de commits en los que se tocaron pruebas y sus tipos (unit / integration / e2e / contract / desconocido), así como la proporción de commits de corrección (fix) acompañados de pruebas.
- 4 dimensiones del rol (`role_profile`): se describe únicamente mediante domain / work_type / time / process_position, sin sintetizarlo en un único puesto de trabajo. Solo se emite cuando existe una identidad con consentimiento registrado del interesado.

El cotejo con los requisitos de la vacante se realiza también sin asignar clasificaciones ni rankings. La vacante declara en `grift project` los ámbitos, verificación, ritmo y entradas requeridos, y `grift align` los sitúa eje por eje junto a las observaciones del candidato. Esta comparación solo clasifica en 5 estados: superposición (overlap), fuera del rango declarado (outside_declared_range), cero observado (observed_zero), no observado (not_observed) y no declarado (not_declared), sin calcular puntuaciones globales, clasificaciones ni resultados de aptitud. Al analizar a nivel de equipo con `--team`, solo se muestra el número de personas que satisfacen el requisito y, si son menos de 3, no se realiza la agregación para evitar la identificación individual.

Cuando la población base es inferior a 20, no se muestran porcentajes sino únicamente el recuento de casos, y lo que no se pudo observar no se presenta como «sin experiencia», sino como «no observado» acompañado de su motivo. `grift verify` recalcula el informe guardado bajo las mismas condiciones y devuelve coincidencia, discrepancia o no verificable, de modo que la parte receptora puede comprobar si ha habido alteraciones o inconsistencias.

Desde la versión 0.9.0, al principio del Markdown de `grift actor` se redactan frases breves que describen la forma de abordar el trabajo visible a partir de los registros. Se detallan las categorías de las áreas modificadas, el ritmo de los cambios, la forma de incorporar pruebas y el modo de participación, indicando el número de casos y el periodo; a continuación, se señala lo que no es visible a través de esos registros y se plantean en forma de preguntas los puntos que conviene contrastar en una entrevista. `grift project` describe la dinámica del repositorio de la vacante con las mismas reglas, sin mostrar cifras por persona ni modalidades de participación individual. `grift align` añade a la correspondencia entre requisitos y registros una serie de preguntas sugeridas para la entrevista. Tanto las frases como las preguntas se seleccionan a partir de las cifras mediante una [tabla de decisión](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.0/docs/trait-profile.md) pública, sin recurrir a IA. Al no incluirse en el JSON, lo que se puede verificar con `grift verify` son las cifras que sirvieron de base para el texto.

Las frases y preguntas sobre una persona solo se emiten cuando se trata de un identificador declarado por la propia persona y con registro de su consentimiento. En caso contrario, se indica en una sola frase el motivo por el que no se muestran. Al presentar a varias personas de forma conjunta (`--all`, `--top`), no se incluyen estas frases.

El método se denomina TEP (Technical Evidence Pipeline, flujo de extracción de evidencia técnica). Consta de cuatro etapas: leer los registros de git, realizar el cómputo con reglas predefinidas, añadir a los valores calculados su denominador y los motivos de aquello que no pudo medirse, y posibilitar que cualquiera pueda recalcularlos con el mismo procedimiento. Encontrará una explicación detallada en la [página de TEP](https://griftai.org/tep) dentro del sitio web de Grift.

La correspondencia entre los términos empleados en esta página y en griftai.org y los términos emitidos en la salida de la CLI es la siguiente:

| Término en el sitio web | Término en la CLI |
|---|---|
| Valores de inspección | observed value (`kind: observed`; incluye valor, unidad y denominador) |
| Tasa de modificación conjunta de pruebas | test co-change |
| Tasa de retrabajo | corrective rework |
| Retoque | path retouch |
| Code recency | survival (solo al especificar `--survival`) |
| Contexto del repositorio | context profile |
| Áreas de trabajo, ritmo de cambios y forma de verificación | surface_profile / change_rhythm / verification_profile |

A partir de la versión 0.9.0, el Markdown de la CLI también redacta las cuatro perspectivas —la clasificación de las áreas modificadas (áreas de trabajo), el ritmo de los cambios (ritmo de cambios), la forma de incorporar pruebas (forma de verificación) y el modo de participación— utilizando las mismas denominaciones que griftai.org. Las claves del JSON se mantienen sin cambios.

En la versión 0.9.2, se habilitó la ejecución mediante una imagen de Docker creada a partir del repositorio grift-cli, sin necesidad de instalar Python en el host. El repositorio que se desee leer debe obtenerse con su historial completo y pasarse a `/repo`. No se pueden utilizar árboles de trabajo creados con `git worktree`.

`grift update` se modificó para que actualice únicamente el entorno en ejecución y muestre la versión instalada tras la actualización, sin utilizar otros entornos presentes en el PATH. `grift update --check` se limita a consultar la información de la versión más reciente en PyPI sin realizar actualizaciones. No existen actualizaciones automáticas ni comunicaciones de comprobación de versión durante los comandos de medición habituales.

`grift contribute` guarda localmente el archivo para envío tras obtener el consentimiento del interesado. No lo envía de forma automática. Dado que los archivos generados con el valor predeterminado `--door local` no pueden enviarse al buzón público, no se muestran el ID de envío, el nombre de archivo en la PR ni las líneas meta, sino únicamente las instrucciones para regenerarlo con `--door public-pr`. Para realizar un envío público, se utilizan el ID de envío, el nombre de archivo en la PR y las líneas meta que muestra la ejecución regenerada, junto con las URL de las dos vías de envío. Tanto en una PR pública enviada por el propio interesado como en una PR delegada con identidad oculta, el contenido del archivo será público.

- Repositorio: [github.com/Cor-Incorporated/grift-cli](https://github.com/Cor-Incorporated/grift-cli)
- Distribución: PyPI «grift-cli» (`pipx install grift-cli`, Python 3.11 o superior)
- Licencia: MIT
- Notas de la versión: [github.com/Cor-Incorporated/grift-cli/releases](https://github.com/Cor-Incorporated/grift-cli/releases) (cambios en cada versión)

## Resultados

El 8 de septiembre de 2026 publicamos la versión [v0.7.2](https://pypi.org/project/grift-cli/0.7.2/) en PyPI. Las métricas se verificaron en 117 repositorios públicos, y tanto las comparaciones en las que se apreciaron distinciones claras como aquellas en las que todavía no fue posible se encuentran publicadas en GitHub (se trata de mediciones internas que no han sido auditadas por terceros).

El 25 de octubre de 2026 cotejamos línea por línea el redactado del sitio web con la salida de la CLI. Dado que la lista con múltiples personas (`actor-index`) aparecía ordenada de mayor a menor número de commits pese a que en las notas se indicaba que «no es una clasificación por orden de mérito», en la versión [0.8.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.8.0), publicada el 26 de octubre de 2026, se modificó el orden para pasar a una ordenación lexicográfica por ID. El valor del número de commits se mantiene visible. Los detalles de estos antecedentes y las cinco condiciones de aceptación fijadas para la serie 0.8 se explicaron en este [artículo de blog](https://cor-jp.com/blog/grift-no-score-no-rank-in-code/).

En la versión [0.9.0](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.0), publicada el 27 de octubre de 2026, se incorporaron las frases introductorias del informe y las preguntas de entrevista mencionadas anteriormente. Al mismo tiempo, se retiraron del Markdown la línea sobre la «intensidad» de las tendencias y la línea relativa a la «orientación» del cotejo, dado que al situar dos informes uno junto al otro podían interpretarse erróneamente como personas «fuertes o débiles» o «adecuadas o no adecuadas». Asimismo, se corrigieron cuatro puntos en los que podían generarse cifras discrepantes con la realidad respecto a las personas.

En la versión [0.9.1](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.1), publicada el 28 de octubre de 2026, se subsanaron incidencias detectadas con posterioridad a la 0.9.0 en las que podían obtenerse cifras discordantes con la realidad sobre personas o vacantes. No se introdujeron nuevos comandos y se mantuvo intacto el principio de no emitir puntuaciones, clasificaciones ni nombres de tipologías. Debido a la actualización de la versión de las definiciones, los informes y cotejos guardados con la versión 0.9.0 ya no se pueden verificar con el comando `grift verify` de la 0.9.1 (las excepciones, como los informes de vacantes generados exclusivamente a partir de requisitos, se detallan en las [notas sobre la migración](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.1/docs/migration-v091.md)).

En la versión [0.9.2](https://github.com/Cor-Incorporated/grift-cli/releases/tag/v0.9.2), publicada el 31 de octubre de 2026, se añadió al apartado de contexto del repositorio en el Markdown de `grift report` la visualización del primer y último año con actividad dentro del historial observado, junto con el numerador y denominador de la frecuencia de etiquetas. Los valores en el JSON permanecen sin cambios. Dado que el último año de actividad se muestra también en personas que siguen en activo, no indica abandono ni baja de la empresa. La frecuencia de etiquetas es un valor anualizado calculado como «número de etiquetas ÷ días del periodo de actividad × 365,25», y no equivale al recuento observado de lanzamientos de versiones. En repositorios cuyo periodo de actividad sea inferior a 20 días no se realiza el cálculo anualizado, mostrándose únicamente el recuento de etiquetas y de días.

No se añadieron nuevos comandos y se mantiene intacto el principio de no emitir puntuaciones, clasificaciones ni resultados de aptitud. Tampoco incluye correcciones que alteren los valores de análisis; sin embargo, al haberse incrementado la versión de las definiciones, los informes y cotejos guardados con la versión 0.9.1 ya no se pueden verificar con el comando `grift verify` de la 0.9.2 (las excepciones, como los informes de vacantes generados exclusivamente a partir de requisitos, se detallan en las [notas sobre la migración](https://github.com/Cor-Incorporated/grift-cli/blob/v0.9.2/docs/migration-v092.md)).

Actualmente avanzamos con agencias de empleo y empresas de SES en los preparativos de pruebas piloto orientadas a concretar los motivos de recomendación a partir de registros generados localmente por los propios candidatos. También atendemos consultas de responsables de selección de empresas con desarrollo propio interesados en realizar pruebas piloto para comprobar, a partir de los registros compartidos por los candidatos, la trayectoria de su trabajo. Sobre la base de los resultados de estas fases piloto, el objetivo es iniciar la disponibilidad de la versión oficial a lo largo de 2027. Grift se presenta asimismo en [griftai.org](https://griftai.org).

La filosofía de Grift se explica también en sendos artículos publicados en [Qiita](https://qiita.com/terisuke/items/c6bb68b3af0db3d43bb1) y [note](https://note.com/cor_instrument/n/nd58ba0955317).
