# Contributing

Thank you for helping. Bug reports, fixes, translations and documentation are all welcome.

## Before you start

- Search the [open issues](https://github.com/lunoeditor/luno-editor/issues) first.
- Open an issue before a large change, so we can agree on the approach.
- Problems in the editor itself belong in [luno-editor](https://github.com/lunoeditor/luno-editor/issues).

## Set up

```bash
git clone https://github.com/lunoeditor/luno-editor
cd luno-editor
npm install
```

## Check your change

```bash
npm run build
npm run typecheck
npm test
```

Changes to what people see or type also need the browser tests:

```bash
npx playwright install chromium firefox webkit
npm run test:e2e
```

`npm run demo` opens the demo. `FUZZ_RUNS=2000 npm test` searches harder for editing bugs; use `FUZZ_FROM` to continue from another seed.

## Pull requests

- Keep one topic per pull request.
- Add a test for every fix.
- Add a line to `CHANGELOG.md` when users will notice the change.

By contributing you agree that your work is released under the [MIT license](./LICENSE).
