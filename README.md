# Stackpager

Pick the tools in your tech stack, and Stackpager watches them for vulnerabilities and important news.

This is the frontend only. Alerts are sample data, stacks are saved in the browser's localStorage, and no emails are sent.

## Run it

You only need Docker. Dependencies are installed inside the image, not on your machine.

```bash
docker compose up --build
```

Then open http://localhost:3000. Edits under `src/` reload by themselves. After changing `package.json` or a config file, run the command again.

The port is only open on this machine. If that is a remote server, forward it from your computer with `ssh -L 3000:localhost:3000 <server>`.

Other commands:

```bash
docker compose run --rm web npm run lint
docker compose run --rm web npm run typecheck
docker build --target prod -t stackpager .
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/catalog.ts` | Categories and tools in the picker. Add a tool here. |
| `src/lib/tech-icons.ts` | Logo paths from Simple Icons |
| `src/lib/alerts.ts` | Sample alerts. Replace with API data. |
| `src/lib/stacks.ts` | Sample stacks, default alert settings and alert matching |
| `src/lib/stack-store.ts` | Saves stacks in the browser. Replace with API calls. |
| `src/components/builder/` | The Create Stack flow |
| `src/app/globals.css` | Colors, fonts and animations |
