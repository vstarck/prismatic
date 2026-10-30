# FizzBuzz

Classic FizzBuzz (1..N) as a Prismatic low-code integration. It is a small, readable reference for
loops, code steps, config vars and step references.

- **Status:** hand-authored, **not yet imported** into Prismatic. Logic verified locally with a scratch runner. Prismatic ID: _n/a_.
- **Source of truth:** `integration.yaml` (definitionVersion 7, same shape as the sandbox export in `examples/`).

## Flow: FizzBuzz

```
FizzBuzz Trigger      webhook-triggers/webhook     invoke the flow's webhook (body ignored)
Build Numbers         code/runCode                 reads "FizzBuzz Limit", returns [1..N]
Loop Over Numbers     loop/loopOverItems           Repeat for Each, items = buildNumbers.results
  └ Evaluate Number   code/runCode                 currentItem → "Fizz" | "Buzz" | "FizzBuzz" | "n"
Log Result            code/runCode                 logs the sequence + counts, returns { results, counts }
```

- Inside the loop, `stepResults.loopOverNumbers.currentItem` is the current number. `index` is also available (0-based).
- After the loop, `stepResults.loopOverNumbers.results` is the array of *Evaluate Number*'s results, one
  per iteration, because a loop collects the results of its last step
  ([docs](https://prismatic.io/docs/integrations/low-code-integration-designer/looping/)).

## Config

| Var | Type | Default | Notes |
|---|---|---|---|
| FizzBuzz Limit | string | `100` | Integer from 1 to 10000. Anything else fails the *Build Numbers* step with a clear message. |

## Expected output (limit 15)

```
INFO  FizzBuzz: evaluating 1..15
INFO  FizzBuzz result (15 items): 1, 2, Fizz, 4, Buzz, Fizz, 7, 8, Fizz, Buzz, 11, Fizz, 13, 14, FizzBuzz
INFO  FizzBuzz counts: {"Number":8,"Fizz":4,"Buzz":2,"FizzBuzz":1}
```

With the default 100: Number 53, Fizz 27, Buzz 14, FizzBuzz 6.

## Import and try

```bash
prism integrations validate-yaml integrations/fizzbuzz/integration.yaml   # Prismatic validates, no import
prism integrations import --path integrations/fizzbuzz/integration.yaml   # creates a NEW integration
```

Then deploy a test instance, or use **Test** in the designer, and check the execution logs for the two
`FizzBuzz` lines. After the first import, export it back
(`prism integrations:export <ID> > integrations/fizzbuzz/integration.yaml`) and commit the diff. That
shows what Prismatic adds or normalizes on import, which is useful input for arc 0002.

## Design choices

- **Repeat for Each instead of Repeat X Times (`loopNTimes`).** `loopNTimes` exists, but the YAML key of
  its "Number of Iterations" input isn't documented and hasn't been seen in an export yet. Every
  construct here has been seen in a real export, so the import is less likely to fail. Once
  we see a `loopNTimes` export, *Build Numbers* could go away (use `index + 1`).
- **Code steps for the logic.** No built-in component does modulo branching cleanly. A Branch step per
  case would mean 3 branches inside the loop and much more YAML for the same behavior.
- **Logging via the code step's `logger`.** `logger.info` lines show up in the execution logs.
  There is also a built-in **Log** connector (see `docs/prismatic/low-code/connectors.md`). The code step
  is kept here because it also computes the counts. Log lines are truncated at 4,096 characters, which a
  limit far above 100 would hit.
