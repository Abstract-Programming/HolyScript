- When clarifying task requirements, ask user about every vagueness you see
- When clarifying task requirements, try to expand the problem context to get the global vision
- Use the `Option` type from `@awerlogus/data-types/lib/option.js` instead of relying on `undefined`
  - Example: `import * as O from '@awerlogus/data-types/lib/option.js'`
- Use `O.none` instead of `undefined` (do not use `O.some(x)`, instead just use `x`)
- Use `O.isSome` to check presence and `O.isNone` to check absence instead of direct `undefined` comparisons
- Use the `Nullable` type from `@awerlogus/data-types/lib/nullable.js` to perform `null` checks
  - Example: `import * as N from '@awerlogus/data-types/lib/nullable.js'`
- Use `N.isSome` to check presence and `N.isNull` to check absence instead of direct `null` comparisons
- Use `J.decode` and `J.encode` from `@awerlogus/data-types/lib/json.js` instead of `JSON.parse` / `JSON.stringify`
  - Example: `import * as J from '@awerlogus/data-types/lib/json.js'`
- Prefer the `type` keyword and arrow functions over classes and interfaces
- Avoid using the `any` type
- Prefer `Array<T>` over `T[]`
- Prefer `ReadonlyArray<T>` over `Array<T>` for negative polarity if array is not modified
- Keep functions generic when practical (specialize them only when necessary at call sites)
- Avoid semicolons unless required by the language or an external style guide
- Use single quotes for string literals (including import paths)
- Do not add explicit return types unless the function is recursive or the return type cannot be inferred
- Prefer arrow functions over the `function` keyword
- Use concise arrow bodies when they improve readability (avoid trivial `return value` when `=> value` is clear)
- Sort imports by line length in descending order (longest first)
- Separate value imports and type-only imports into distinct import statements
- Always use curly braces for control statements (`if`, `else`, `for`, `while`, `do`, `switch`) — include braces even for single-line bodies to reduce mistakes
- For switch statements, always use curly braces for each case block, even for single-line cases
- To assert unreachable branches, use `F.absurd(value)` from `@awerlogus/data-types/lib/function.js`
  - Example: `import * as F from '@awerlogus/data-types/lib/function.js'`
  - Use this after exhaustive handling of union variants to ensure added variants are detected during review
- Always put an empty line after the last const/let statement in a consecutive group
- Never put an empty line between consecutive const statements
- Never put an empty line between consecutive let statements
- Always put an empty line before return statements
- Never use `!` operator to check for undefined, null, zero or empty string
- Never use `if (x)` or `x ? ` to check for non undefined, null, zero or empty string
- Prefer `??` over `||` when possible
- Never use the `git add -A` command
- Prefer snake_case over camelCase when working with SQL.
- Never use Task tool. Never use Explore tool. Prefer cost effective ways of getting job done.

# Task Workflow

Principle: thoroughness over speed. Better to ask an extra question than to make a wrong assumption.

## Before starting any task

1. Ask ALL clarifying questions BEFORE writing code. Minimum set:
   - expected result: exact format, inputs/outputs, example;
   - edge cases and expected behavior in each;
   - what is explicitly OUT of scope;
   - "done" criterion — how the user will verify it.
2. Do not make assumptions. Any ambiguity, under-specification, or contradiction = question to the user. If the codebase has a similar solution — ask whether to follow it.
3. If a question blocks only part of the task — ask along the way, do not pile everything into one moment without necessity. But code must not be written before blocking questions are answered.

## During work

4. New questions and discovered ambiguities — stop and ask. Do not "guess it out".
