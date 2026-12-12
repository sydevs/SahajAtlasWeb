# Stack

Which package or house module does each job here. A row is added after a review correction, or
where the repo has two ways and prefers one. A row a linter can hold becomes a lint rule and leaves
this table, unless holding it would refuse correct code.

| Job                                      | Use                                                      | Not                                                                                             | Example                |
| ---------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------- |
| A string format — email, URL, date, time | zod's own parser: `z.email()`, `z.url()`, `z.iso.date()` | `z.string().email()`, which zod 4 deprecates; `.trim().email()` has no top-level form and stays | `src/lib/shape/iso.ts` |

The zod `.refine` ban that sends a reader here is in `eslint.config.js` (`NO_ZOD_REFINE`, #677),
not in a row: it is one a linter holds.
