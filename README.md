# Pocket Park

A tiny momentum puzzle with five parks and a real Box2D-derived physics simulation. Set the launch angle and push, collect all three rings and rest in the bowl.

## Local development

Use the Node version in [.node-version](.node-version) and the pnpm version in [package.json](package.json). No account, key or external service is needed.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

Open the URL printed by the dev command, normally **https://pocket-park.localhost**. [Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on its first run to bind port 443 and trust a local certificate.

## Verify and preview

```sh
pnpm run check:ci
pnpm run preview
```

On Linux, run `pnpm run test:browser:install --with-deps` first if system libraries are missing.

The production build can reopen offline after its service worker activates; dev mode has no offline cache. Registration failure is silent, so test a disconnected reload before relying on it.

See [product intent](PRODUCT.md), [security](SECURITY.md), [third-party notices](THIRD_PARTY_NOTICES.txt) and the [license](LICENSE).
