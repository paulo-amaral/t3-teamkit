# Contributing

Thanks for helping. Small pull requests are the fastest to review.

## Add a template

1. Copy `templates/lean.json` to `templates/<id>.json`. Set `id`, `title` and `hint`.
2. Exactly one agent has `"lead": true`. Give every agent a `kind`, a `mission` and an `output`.
3. Run `npm test`. It checks every template with every mix of providers.
4. Add a row to the table in `README.md`.

Good roles are short and say what the agent returns and what it must not do.

## Update models

Edit `src/models.js`. Use the ids that T3 Code shows in its model picker.

## Run it locally

```sh
npm install
npm test
node bin/cli.js create --dry-run
```

Tests use a stand-in for the `t3` command and a sample OpenBot database. They never touch your real apps.
