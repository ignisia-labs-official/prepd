# Prepd

Prepd is a free meal planner. Plan the week, track what is in your pantry, and get a grocery list that buys only what is missing. It works on a phone first and works offline.

## Structure

- Static web app and marketing pages at the repo root.
- Cloudflare Worker in `worker/` with a D1 database.
- Tests in `tests/` and tooling in `tools/`.

## Development

```sh
npm install
npm test
```

Secrets are not stored in this repo. Copy the example files and set local values as environment variables or Worker secrets.

## License

Source-available. See [LICENSE](LICENSE). You may not distribute or sell this software, and any product built with it must show the credit: Made using an Ignisia Labs product.
