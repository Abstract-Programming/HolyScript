---
name: signature-probing
description: Probe an emitted TypeScript signature for over-restriction (a correct call is rejected) or unsoundness (an incorrect call is accepted), and propose a more general signature. Use when a compiled-output test in this repository (an expectedOutput signature plus assertAcceptsCallers callers) must be stress-tested, or when a signature edit is being considered.
---

# Signature probing

This project compiles a source language into TypeScript and pins the emitted types in tests: `expectedOutput` holds the generated signature, `assertAcceptsCallers` adds callers on top of the compiled module and asserts the whole program typechecks. A signature can be too wide (it accepts calls that break the implementation) or too narrow (it rejects calls that are fine). This skill finds which one it is, with evidence, before anything is edited.

## Hard scope

Only these findings count. Everything outside this list is noise, even when `tsc` disagrees.

In scope:

- monomorphic functions only — `b`, `c`, `d` are plain non-generic functions/values;
- parameters of every probed lambda are explicitly annotated;
- no overloads.

Out of scope, never probe and never report:

- generic functions (`<T>(x: T, y: T) => ...` and anything rank-1 or higher);
- overload sets;
- `this` parameters;
- untyped lambdas (unannotated parameters);
- inputs of type `any` anywhere in `b`, `c`, `d` (a candidate case whose declaration mentions `any` is dropped);
- mismatches that come from TypeScript semantics unrelated to the signature's inference, not from the signature shape itself;
- arity leniency: a callee whose parameter count (required plus optional) is below the arity of the call the body performs. TypeScript's assignability ignores extra parameters, so a zero-parameter `f` is accepted for `(p0: $1) => unknown` while the body line `f(b)` fails with `Expected 0 arguments, but got 1.` (`TS2554`). The runtime is unaffected — JavaScript drops extra arguments — and the error exists only at the direct call in the body. This is the most frequent false positive on signatures built from plain call signatures, so it is never reported as a finding. A tuple rest does not fix it: `(...args: [p0: $1]) => unknown` still accepts a zero-parameter function. Measured boundary (case 26 of `src/compiler.test.ts`): reproduced for `b` with 0 parameters, `d` with 0 or 1 parameter where the body passes 2, `f` with 0; not reproduced for more parameters than the call has (such a callee is not assignable at all), for rest parameters, or for exactly the call arity.

Note on the last point: TypeScript's own assignability rules (for example `{}` accepting primitives, `unknown` accepting everything, or arity leniency) are the ground rules, not defects. What is a defect is a disagreement between the signature and the implementation body once both are checked against concrete values.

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

## Procedure

1. Extract the signature under test from the test's `expectedOutput` block. Turn `export const $a = <...>(...) => { ... }` into a `declare const $a: <...>(...) => <return>` with the same type; the implementation is not needed, only the call-site checking is.
2. Read the test body to learn which argument goes to which parameter position, and write the ground-truth call lines accordingly.
3. Rewrite the `CONFIG` of `scripts/probe.mjs` for this test: the signature variants, the lines the compiled body performs (`truth`), and one case per candidate input set (`decls` is emitted verbatim, so the number of declared values is not fixed and the call lines live in the config).
4. Run it. Read the per-case table, then the mismatch list. Prediction before the run is not a step: a guessed verdict costs a run and is often wrong.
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

Here `truth` is `['c(b)', 'd(c)']`, a variant call is `$a({ c, d })(b)`, and a case declares `b`, `c`, `d` but the compiled signature may name them differently in its type parameters.

A single run covers one shape. When both shapes need probing, run the script twice with different configs.

## Grid guidance

Keep runs small — one run is 5-8 values per axis, roughly 1000-3000 triples. Large sweeps are a waste of time and hit tool timeouts.

Observed axes, not a checklist — re-derive the axes from the shape under probe:

- the parameter types of `b`, including unions whose member absorbs a function type (for example `number | object`), plus `unknown`, `object`, `{}`, `Function`, `object | (() => void)`;
- the return type of `b` — it changes inference, so vary it (`0`, `{ m: 1 }`, `(n: number) => string`);
- `c` and `d` values: literal (`1`, `'x'`) versus widened (`1 as number`, `'x' as string`), objects, functions, tuples, arrays, `null`, `undefined`;
- structural variants of the parameters: optional (`y?: number`), rest (`...y: Array<unknown>`), tuples and readonly tuples;
- arity: do not spend a run on it. The boundary is fixed and listed in the hard scope above; a grid of 0/1/2/3-parameter callees only re-derives the arity-leniency exclusion.

One axis per run, and always include the triples that are already green in the test: those prove a candidate signature does not lose ground while it buys precision.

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
3. The arity rows, named as ground rules, with the measured boundary table.
4. What is still not covered.

Do not manufacture a counterexample to fill the first template.

## Editing the test (after approval only)

Change `expectedOutput` to the approved signature, then extend `assertAcceptsCallers` inside the same test:

- plain lines for calls that are correct and must be accepted (formerly rejected ones get a short comment saying why they are valid);
- `// @ts-expect-error <reason>` lines for calls that are incorrect and must be rejected;
- group the new lines under a comment naming the family they cover.

Every added line must come from the verification run: no line is written by hand without a `tsc` result behind it.

- Copy declarations exactly as they were probed. Rewriting `'a'` into `'a' as string` or `1` into `1 as number` changes the checked types and voids the rule above; re-run the probe with the final text instead of reformatting.
- The callers string goes through `prepareExpectedOutput`, which strips four leading spaces from every line: added lines carry the same four-space indentation as their neighbours.
- The test file itself is not run to confirm the edit (repository rule). The `tsc` run on the probe file is the verification; the assembled test is checked by review.

## Bundled script

`scripts/probe.mjs` generates the probe file, runs `tsc`, maps diagnostics back to cases, and prints the table. Rewrite the `variants`, `truth` and `cases` arrays for the test under probe (`cases[].decls` is a list of declaration lines, `variants[].call` and `truth` are call lines), then run:

```sh
node .agents/skills/signature-probing/scripts/probe.mjs
```

It writes `/tmp/signature-probe.ts` and `/tmp/signature-probe-tsc.log`, runs `tsc` with `--noEmit --strict --skipLibCheck --target esnext --ignoreConfig` from `/tmp`, and prints one row per case with `direct` and each signature variant.

Multi-line `decl`/`decls` entries are allowed: the script splits every body entry on newlines while recording block boundaries, so diagnostics stay attributable to one case. Keep that split if you rewrite the script — recording `lines.length` for an entry containing newlines silently misattributes diagnostics to neighbouring cases.

Two environment details the script relies on, keep them if you rewrite it:

- `cwd` must be a directory without `tsconfig.json`, and `--ignoreConfig` must be passed — otherwise `tsc` stops with `TS5112` because the repository has a `tsconfig.json`;
- block boundaries must be recorded while generating the file, so line numbers from `tsc` are attributable to a single case.
