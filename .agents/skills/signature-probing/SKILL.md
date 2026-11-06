---
name: signature-probing
description: Probe an emitted TypeScript signature for over-restriction (a correct call is rejected) or unsoundness (an incorrect call is accepted), and propose a more general signature. Use when a compiled-output test in this repository (an expectedOutput signature plus assertAcceptsCallers callers) must be stress-tested, or when a signature edit is being considered.
---

# Signature probing

This project compiles a source language into TypeScript and pins the emitted types in tests: `expectedOutput` holds the generated signature, `assertAcceptsCallers` adds callers on top of the compiled module and asserts the whole program typechecks. A signature can be too wide (it accepts calls that break the implementation) or too narrow (it rejects calls that are fine). This skill finds which one it is, with evidence, before anything is edited.

## Hard scope

Only these findings count. Everything outside this list is noise, even when `tsc` disagrees.

In scope:

- monomorphic functions only — `b`, `c`, `d` are plain non-generic functions/values. This restricts the probed values, not the emitted signature: the signature itself may be generic, overloaded or use `NoInfer` (case 25 pins overloads);
- parameters of every probed lambda are explicitly annotated;
- no overloads.

Out of scope, never probe and never report:

- generic parameters — `b`, `c` or `d` declared as a generic function (`<T>(x: T, y: T) => ...`) or anything rank-1 or higher. The probed `$a` itself is generic in every services-object test (`<$1>($: $A<$1>) => (b: $1) => ...`); that is the normal case, not an exclusion;
- overload sets;
- `this` parameters;
- untyped lambdas (unannotated parameters);
- inputs of type `any` anywhere in `b`, `c`, `d` (a candidate case whose declaration mentions `any` is dropped);
- mismatches that come from TypeScript semantics unrelated to the signature's inference, not from the signature shape itself;
- arity leniency: a callee whose parameter count (required plus optional) is below the arity of the call the body performs. TypeScript's assignability ignores extra parameters, so a zero-parameter `f` is accepted for `(p0: $1) => unknown` while the body line `f(b)` fails with `Expected 0 arguments, but got 1.` (`TS2554`). The runtime is unaffected — JavaScript drops extra arguments — and the error exists only at the direct call in the body. This is the most frequent false positive on signatures built from plain call signatures, so it is never reported as a finding. A tuple rest does not fix it: `(...args: [p0: $1]) => unknown` still accepts a zero-parameter function. Measured boundary (case 26 of `src/compiler.test.ts`): reproduced for `b` with 0 parameters, `d` with 0 or 1 parameter where the body passes 2, `f` with 0; not reproduced for more parameters than the call has (such a callee is not assignable at all), for rest parameters, or for exactly the call arity. It also reproduces for the expected type of a callback member: an arm `(p0: never) => unknown` is not assignable to a zero-arity member `() => void`, so the defaulted arm makes `d` itself rejected (case 25, `arm-zero-arity`). A message about that arm is the same ground rule, not a finding.

Note on ground rules: TypeScript's own assignability rules (for example `{}` accepting primitives, `unknown` accepting everything, or arity leniency) are the ground rules, not defects; a defect is only a disagreement between the signature and the implementation body on concrete values (see the ground-truth section).

Intersection normalization is excluded by project policy, not a finding, and it must never be probed or reported even when `tsc` disagrees. The excluded phenomenon: a parameter typed `$1 & $2` is instantiated into a real intersection, and TypeScript reduces that intersection to `never` wherever two constituents disagree on a literal-typed property, while the body checks the value against each parameter separately and accepts it. Conflicts of literal-typed properties (`{ p: 1 }` against `{ p: 2 }`, values typed or asserted as `never`) are simply not tested. Measured (case 2 of `src/compiler.test.ts`): with `c: (x: { p: 1 }) => 0`, `d: (x: { p: 2 }) => 0` and `b` declared `{ p: 1 } as { p: never }`, the signature rejects with `The intersection '{ p: 1; } & { p: 2; }' was reduced to 'never' because property 'p' has conflicting types in some constituents.` Recognition matters, because the distributed form `(A | B) & (C | D)` does not name `never` in its message: it reports a union of intersections instead, and `NoInfer` placement flips the verdict (`NoInfer<$1 & $2>` is applied after distribution, `NoInfer<$1> & NoInfer<$2>` keeps the two checks apart). Neither message is a reason to change a signature.

A verdict is never predicted, only read from the run. Intuition about union-valued callees fails regularly: calling a union of functions whose parameter types are identical is allowed, and its return type is the union of the returns, so such a case is green even when the members disagree on what they return.

## Ground truth

The signature is never the ground truth. The ground truth is the body executed with concrete values:

```ts
const b = (x: object, y: {}) => 0
const c = 1 as number
const d = 'x' as string
b(b, c)   // first call of the body
b(c, d)   // second call of the body
```

If that snippet typechecks, the call is correct; if it fails, the call is incorrect. Then compare each candidate signature against the same triple of declarations.

Classification:

| direct calls | signature | verdict |
|---|---|---|
| ok | ok | consistent |
| ok | rejected | **imprecision** — the signature accepts fewer calls than the implementation supports |
| rejected | ok | **unsoundness** — the signature accepts a call the implementation breaks on |
| rejected | rejected | consistent |

A case whose direct calls fail for a reason unrelated to the signature is worthless: it shows as `rejected | rejected` and silently counts as consistent. Measured traps: `const c: { p: never } = { p: 1 as never }` is an invalid assertion (`TS2352`), not a signature check; `b = () => 0` together with a body line `b(d)` gives `TS2554`, so a parameterless `b` has to be written `b = (x?: unknown) => 0`; `number` is not assignable to `object`, so `b = (x: object) => …` does not fit a callback parameter typed `p0 = number`; `c` outside `p0`, or inside only one of the two unions, fails the truth before the signature is involved. Read the `direct` column message before spending a variant on a row.

The declarations above and the variant call must name the same values. A value written inline at the call site is contextually typed by the signature, while the same arrow declared with `const` is not: `$a({ c, d })((n: number) => 'a')` keeps the literal return `'a'`, but `const b = (n: number) => 'a'` widens it to `string`. Inlining in the variant what the truth block declares compares two different types and reports a false verdict. Either reference one declared value from both blocks or annotate it in both places.

## Procedure

1. Extract the signature under test from the test's `expectedOutput` block. Turn `export const $a = <...>(...) => { ... }` into a `declare const $a: <...>(...) => <return>` with the same type.
1a. Typecheck the emitted module as well, not only the call sites: the type alias, the body and a caller, for every candidate. A call-site-only probe approves signatures whose body stops compiling. Measured: a service typed as an intersection of unions (`c: NoInfer<$1 | ((p0: $4) => $5)> & NoInfer<$2 | ((p0: $7) => $8)>`) scored 27/27 on call sites and then failed the module with `Argument of type '… & …' is not assignable to parameter of type '$1 | ((p0: $4) => $5)'` (`TS2345`) at the body line `$.d($.c)`. The emitted signature is checked in two places, so a candidate must survive both.
2. Read the test body to learn which argument goes to which parameter position, and write the ground-truth call lines accordingly.
3. Rewrite the `CONFIG` of `scripts/probe.mjs` for this test: one variant per candidate signature, one `truth` line per call the compiled body performs, one case per candidate input set. The field-level rules are listed in the bundled-script section.
4. Run it. Read the per-case table, then the mismatch list.
5. Shrink every mismatch to the minimal declarations that still disagree, and determine the boundary: which neighbouring variants reproduce the phenomenon and which do not. A finding without a boundary is not a finding.
6. Only after the user approves a signature change, edit the test: `expectedOutput` plus the `assertAcceptsCallers` additions (see below).

Do not run the test suite itself. This skill works entirely through `tsc` on throwaway files in `/tmp`.

## Test shapes in this repository

The two shapes below appear in the compiled-output tests. Derive the declarations and the call lines from the test body instead of copying an example.

Positional arguments — the body calls parameters with each other, callers pass the values in order:

```ts
const a = (b, c, d) => {
  b(b, c)
  b(c, d)
}
```

Here `truth` is `['b(b, c)', 'b(c, d)']`, a variant call is `$a(b, c, d)`, and a case declares `b`, `c`, `d`.

A services object — the body receives a record of services, callers build that record:

```ts
const a = (b) => {
  c(b)
  d(c)
}
```

Here `truth` is `['c(b)', 'd(c)']`, a variant call is `$a({ c, d })(b)`, and a case declares `b`, `c`, `d` but the compiled signature may name them differently in its type parameters. A curried signature fixes its type parameters at the first call, so `b` is never an inference site there: it is a plain assignability check against the already instantiated type. Measured on case 1 of `src/compiler.test.ts`: adding `NoInfer` to `b` changed none of 14 verdicts.

A single run covers one shape. When both shapes need probing, run the script twice with different configs.

## Grid guidance

Keep runs small — one run is 5-8 values per axis, roughly 1000-3000 triples. Large sweeps are a waste of time and hit tool timeouts.

Observed axes, not a checklist — re-derive the axes from the shape under probe:

- the parameter types of `b`, including unions whose member absorbs a function type (for example `number | object`), plus `unknown`, `object`, `{}`, `Function`, `object | (() => void)`;
- the return type of `b` — it changes inference, so vary it (`0`, `{ m: 1 }`, `(n: number) => string`);
- `c` and `d` values: literal (`1`, `'x'`) versus widened (`1 as number`, `'x' as string`), objects, functions, tuples, arrays, `null`, `undefined`;
- structural variants of the parameters: optional (`y?: number`), rest (`...y: Array<unknown>`), tuples and readonly tuples;
- function-valued sources: `c` as a callback `(y: number) => string` next to plain values, and `d` whose parameter is a union with a callback (`number | ((y: number) => string)`), otherwise the shapes of cases 25, 28 and 29 are not exercised;
- a parameter wider than the value (`d` accepting `number | string` while `c` is `number`) and a callee narrower than a deeper annotation: they separate a type parameter inferred from the source from one inferred from the receiver;
- arity: do not spend a run on it — the boundary is fixed in the hard scope above, so a grid of 0/1/2/3-parameter callees only re-derives the same exclusion.

One axis per run, and always include the triples that are already green in the test: those prove a candidate signature does not lose ground while it buys precision.

## Measured inference facts

Each was read from `tsc` runs on a grid, not predicted. They are about signature shapes, outside the hard-scope exclusions.

- `NoInfer` on a source that also feeds a deeper annotation is over-restrictive. Case 28 (`$.d($.c); b($.c); $.d(b)`): with `c: NoInfer<$1>` and `b: (p0: $3 | $1) => $4`, `$1` is taken from the parameter of `d` and `b` is forced to accept everything `d` accepts. With `d = (x: number | ((y: number) => string)) => 0`, `c = 1 as number`, `b = (x: number) => 'a' as string` the body is correct and the call is rejected (`Type 'number' is not assignable ...` on `b`). `NoInfer` is safe only when the type parameter is not observed in a deeper arrow.
- The source then needs its own type parameter and the receiver slot a separate one: `c: $1` with `$1 extends $2` and `d: (p0: $2) => unknown`. `extends` and `NoInfer<$2> & $1` agreed on 126 triples; prefer `extends` (no instantiated intersection, so no never-reduction).
- `extends` between type parameters of one list is legal in any order (forward reference), and they are inferred in one call.
- A union parameter is reduced by TypeScript on members matched by a fixed type (an outer type parameter, a primitive, a constructor) before inference of the remaining type parameters; a callback shape or the function's own type parameter does not reduce it. That is why `(p0: $1 | $2)` and `((p0: $1) => R) & ((p0: $2) => R)` are not interchangeable for a type parameter inferred in the same call.
- A value that shares a parameter with a callback (`d(c)`, `d(b)`) must not be forced to extend the callback: `c: $1 extends ((p0: $2) => $3)` rejects `c = 1` for `d = (x: number | cb) => 0`. Give `c` its own slot: `d: ((p0: $1) => unknown) & ((p0: cb) => unknown)`, `c: NoInfer<$1>` (case 29).

## Choosing a signature

Judge a candidate by two counters against the ground truth over the whole grid:

- it must accept at least as many correct calls (more is better);
- it must reject at least as many incorrect calls (more is better).

Prefer a formulation in which every type parameter of the signature appears in a single position of the emitted type. When a candidate is worse on either counter, say so instead of defending it.

## Reporting

Report, in this order:

1. The minimal counterexample: `b`/`c`/`d` declarations, the call that disagrees, and the exact `tsc` message, quoted shortest decisive part.
2. The classification (imprecision or unsoundness) and the boundary of the phenomenon.
3. A candidate signature, plus the instantiation it produces for the counterexample, and what it does to the unsound cases.
4. The verification table with the per-variant counters.
5. What is still not covered by the check.

When the run finds no mismatch, or only arity-leniency ones, report instead:

1. **No finding**: the axes the grid covered and the counter split per variant (correct calls accepted, incorrect calls rejected).
2. Why the signature is already inference-consistent: for each type parameter, the position it is inferred from and how that matches the calls the body performs. Example: `$2` from `b`'s `p0`, `$3` from `d`'s `p0`, `$4` from `d`'s `p1`, `$1` from `f`'s `p0`, with `c: NoInfer<$2 & $3>` and `e: NoInfer<$4>` checked against exactly the positions the body uses.
3. The arity rows, named as ground rules, with the boundary already measured in the hard scope.
4. What is still not covered.

When two candidate signatures are compared (an overload set against a union, an intersection against `extends`, `NoInfer` on or off), the same grid gives a third outcome:

1. **Equivalent on the grid**: the number of triples and that the verdict of both variants agrees on every one (print only the rows where they differ; zero rows is the result). Say which axes were varied, because agreement on a thin grid proves little.
2. If they differ, each differing row is classified by the ground truth like any other mismatch; a difference where both variants agree with the truth is not a finding.

Do not manufacture a counterexample to fill the first template.

## Editing the test (after approval only)

Change `expectedOutput` to the approved signature, then extend `assertAcceptsCallers` inside the same test:

- plain lines for calls that are correct and must be accepted (formerly rejected ones get a short comment saying why they are valid);
- `// @ts-expect-error <reason>` lines for calls that are incorrect and must be rejected;
- group the new lines under a `//` comment naming the family they cover. A `// @ts-expect-error` covers only the single line that follows it, so every rejected call gets its own directive; one directive above a group of calls leaves all but the first unmarked and the test fails (cases 1 and 2 did exactly that). The reason text may be repeated or shortened, the directive may not.

Every added line must come from the verification run: no line is written by hand without a `tsc` result behind it.

- Rewriting a probed declaration (`'a'` into `'a' as string`, `1` into `1 as number`) changes the checked types, so copy it verbatim; re-run the probe with the final text instead of reformatting (same-values rule above).
- The callers string goes through `prepareExpectedOutput`, which strips four leading spaces from every line: added lines carry the same four-space indentation as their neighbours.
- The edit is confirmed by compiling the assembled block, not by running the test (see procedure): `node .agents/skills/signature-probing/scripts/check-case.mjs <case number>` does it (extracts both template strings, applies the same strip as `prepareExpectedOutput`, prints every directive with its decisive message and a hint when a directive covers a group). By hand it is: extract both template strings from the test, apply `prepareExpectedOutput` to both, and run `tsc` on the result twice — with the directives it must exit 0 (an unused directive is `TS2578`), and without them it must report errors on exactly the directive lines. Then read each message and check it matches its comment.
- One row, one reason. If a row is invalid twice (for example both `c` and `b` are wrong), the reported error may come from the other cause and the comment turns into a lie; make every `@ts-expect-error` row fail only for the reason it names. Measured on case 25: three of eight new rows at first failed for the wrong cause and had to be rewritten.
- All declarations in `assertAcceptsCallers` share a single module scope, so every added family needs its own identifiers (`bE1`/`cE1`/…); reusing `b`/`c` is `TS2451`. Renaming does not change the checked types, unlike rewriting a declaration.
- Re-read `expectedOutput` right before editing: it may have changed since the probe ran, and a probe against a stale shape verifies nothing.

## Bundled script

`scripts/probe.mjs` generates the probe file, runs `tsc`, maps diagnostics back to cases, and prints the table. Rewrite the `variants`, `truth` and `cases` arrays for the test under probe (`cases[].decls` is a list of declaration lines, `variants[].call` and `truth` are call lines), then run:

```sh
node .agents/skills/signature-probing/scripts/probe.mjs
```

It writes `/tmp/signature-probe.ts` and `/tmp/signature-probe-tsc.log`, runs `tsc` on it from `/tmp`, and prints one row per case with `direct` and each signature variant.

A case may carry its own `call` line, which overrides `variants[].call`; use it when the truth block and the caller have to name the same declarations.

Variant declarations share one scope, so every variant must declare a distinct identifier: two variants declaring `$a` produce `TS2342 Cannot redeclare block-scoped variable` at the top of the file, which maps to no case, and the second column silently re-tests the first signature. The script refuses to start when it finds such a collision.

`declare const` is legal only at top level: inside a case block it yields `TS1184 Modifiers cannot appear here`, and the case shows as `rejected` in every column even when the truth is fine. Give such values a typed initializer instead, for example `const c: ((x: number) => unknown) | ((x: string) => unknown) = (x: unknown) => 0`.

`isOutOfScope` matches `\bany\b` in the declarations, so `(x: any) => 0` initializers make rows disappear (the scope rule itself is listed above); read the `dropped as out of scope` line before the counters. `unknown`-typed initializers and `as`-assertions keep the row.

Multi-line `decl`/`decls` entries are allowed: the script splits every body entry on newlines while recording block boundaries, so diagnostics stay attributable to one case. Keep that split if you rewrite the script — recording `lines.length` for an entry containing newlines silently misattributes diagnostics to neighbouring cases.

One environment detail the script relies on, keep it if you rewrite it: the invocation is `--noEmit --strict --skipLibCheck --target esnext --ignoreConfig`, with `cwd` a directory without `tsconfig.json`. Dropping `--ignoreConfig` or running from the repository makes `tsc` stop with `TS5112`, because the repository has a `tsconfig.json`.
