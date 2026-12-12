# ADR 0001: Render Figma JSON at runtime, and borrow KSP's design

- **Status:** accepted for the prototype, not yet reviewed by a team
- **Date:** 2026-12-12
- **Related:** [RFC 0001](../rfc/0001-check-templates-before-publish.md)

## Context

Developers export templates from Figma as JSON, and apps show them with `<Template kind="..." details={...} slot={...} />`. It has to work in Next 16 / React 19 under SSG, ISR, SSR and CSR, and later as a web component.

The idea was inspired by KSP (Kotlin Symbol Processing). KSP lets a processor read a program through a stable API, report errors, and generate code, all at build time. `msp` has the same kind of input (a tree made by another tool), but it draws that tree while the app runs.

## Decision

1. **Draw the JSON at runtime. Do not generate `.tsx` files.**
2. **Keep the core free of React.** `src/core.ts` calls an injected `h`. React is one caller, and the web component will be another.
3. **Accept one input format:** the JSON of Figma's REST API (`document`, `components`, `componentSets`).
4. **The app owns `load(kind)`.** `msp` knows nothing about URLs, caching or credentials.
5. **JSON can only render components the app registered.** Raw HTML is refused.
6. **Fail with the layer's path** instead of showing a designer's sample text.

## What we take from KSP

| KSP | In `msp` | State |
|---|---|---|
| Processors depend on a small [`api`][api] module, and the compiler details stay in [another one][impl] | Only `core.ts` knows Figma's format | Done |
| Every symbol has a [location][location], and [errors can point at it][logger] | Errors name the layer: `section > header > h1 {title}` | Done |
| Processors [get what they need from outside][provider] (options, logger, code generator) | `createTemplate({ load, components, assetUrl })` | Done |
| [Errors are recorded][haserror], and the run then [ends with a failure code][exit] | A check that lists every problem and fails CI | RFC 0001 |
| [Generates code][codegen] from what it read | Generates types for `details` | RFC 0001 |
| The public API is saved in [`api.base`][apibase], and [`checkApi`][checkapi] helps catch changes to it | The generated types are committed, so a breaking template change shows up in review | RFC 0001 |
| New syntax arrives as an [opt-in feature][features], with [its own visitor][visitornext] | Unsupported layouts and layer types are errors until we add them | Partly: borders, shadows and gradients are still ignored silently |

## What we leave out

| KSP | Why not here |
|---|---|
| [Several rounds][rounds], because generated code can need processing too | A template does not generate other templates |
| [Incremental processing][incremental] | Not worth its complexity until checking all templates is measurably slow |
| [Finding processors on the classpath][serviceloader] | We have one processor. Passing components explicitly is easier to follow and to secure |

## Options considered

| Option | For | Against |
|---|---|---|
| **Draw at runtime** (chosen) | Templates can change without a deploy; one core for React and web components | Errors appear late unless there is a check (RFC 0001); the client version ships the interpreter |
| Generate `.tsx` at build time, like KSP | Full type checking; no interpreter in the browser | Every template change needs a deploy; a separate output for each framework |
| Support each exporter plugin's own format | Works with whatever people already use | The one we tried dropped the vector's shape and the layer ids, and changed the layer's name |

**Revisit this decision if templates always ship together with a deploy.** Generating code would then be the simpler and safer option.

## Consequences

- Good: in Server Components, the browser downloads neither the interpreter nor the JSON.
- Good: the same template works in all four rendering modes.
- Bad: renaming a `{layer}` breaks every app that uses the template. RFC 0001 covers this.
- Bad: we depend on Figma's format. `core.ts` is the only file that should need to change with it.
- Not tested: a real export in Figma's format, Safari and Firefox.

KSP is licensed under Apache 2.0. We reuse ideas only, no code. Links point to commit `24767a3` (2026-12-10).

[api]: https://github.com/google/ksp/tree/24767a359f8a597071d7588e50a00e00129d95c0/api
[impl]: https://github.com/google/ksp/tree/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api
[location]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/symbol/Location.kt#L19-L23
[logger]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/processing/KSPLogger.kt#L21-L31
[provider]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/processing/SymbolProcessorProvider.kt#L7-L10
[haserror]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api/src/main/kotlin/com/google/devtools/ksp/impl/KotlinSymbolProcessing.kt#L492-L505
[exit]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api/src/main/kotlin/com/google/devtools/ksp/impl/KotlinSymbolProcessing.kt#L689
[codegen]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/processing/CodeGenerator.kt
[apibase]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/api.base
[checkapi]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/CONTRIBUTING.md#L42-L44
[features]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/ApiFeatures.kt#L39-L45
[visitornext]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/api/src/main/kotlin/com/google/devtools/ksp/symbol/KSVisitorNext.kt#L25-L28
[rounds]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api/src/main/kotlin/com/google/devtools/ksp/impl/KotlinSymbolProcessing.kt#L595-L659
[incremental]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api/src/main/kotlin/com/google/devtools/ksp/common/IncrementalContextBase.kt
[serviceloader]: https://github.com/google/ksp/blob/24767a359f8a597071d7588e50a00e00129d95c0/kotlin-analysis-api/src/main/kotlin/com/google/devtools/ksp/cmdline/KSPCommonMain.kt#L55
