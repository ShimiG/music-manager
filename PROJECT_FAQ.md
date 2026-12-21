# Music Manager: Project FAQ

## Overview

Music Manager is a desktop music player that plays tracks from YouTube, SoundCloud, Audius and Deezer, and from music files on the user's own computer (MP3, M4A, FLAC, WAV, OGG, Opus and similar formats), in one library and one player. It is aimed at a listener who wants one app for several services and a local collection, with custom playlists that can mix sources, play history, lyrics, and data kept in sync between that person's computers.

Main stack:

- Client: React 19, built with Vite, running inside a Tauri v2 desktop window (Rust shell).
- Local API: Node.js 22 and Express 5. It resolves audio (YouTube through yt-dlp, SoundCloud through its official API or yt-dlp, Audius through its open API, Deezer through a YouTube match or Deezer's 30-second preview), transcodes it to MP3 with ffmpeg, and streams it to the player.
- Storage: SQLite through Node's built-in `node:sqlite` module.
- Cloud sync and accounts: a Cloudflare Worker (TypeScript, Hono) with a D1 database, which each user deploys to their own Cloudflare account.
- Packaging: the API server is built as a Node single executable application with esbuild.
- Tests: Jest and Supertest for the server, Vitest for the Worker.

The server can also run as a website that serves the web client itself; the repository includes a Render configuration for this.

## Status

Music Manager has downloadable releases on the repository's GitHub Releases page. The most recent release is tagged v2.3.0 ("Music manager - UI refresh", published 26 November 2026). It carries desktop installers for macOS on Apple Silicon (.dmg) and Windows x64 (setup .exe and .msi). The version set in `package.json`, `client/package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` is 2.3.0. The installers attached to releases up to and including v2.3.0 have 2.0.1 in their file names, the version those files carried when the installers were built. `CHANGELOG.md` is generated from the release tags and has an entry for each release from v0.0.3 to v2.3.0.

The installers are built by a GitHub Actions workflow that runs when a release is published, and they are not signed with a paid certificate. A separate CI workflow runs lint, the test suite and a server boot test on Linux, macOS and Windows for pull requests to `main` and pushes to `main`.

How a user can run it:

- Install the app from a release installer, or run it from source with Node.js 22.13 or newer (`npm install`, then `npm run dev`).
- Sign-in requires the user's own cloud service (the Cloudflare Worker in `cloud/`), deployed by following `cloud/README.md`.

Deployed version: the repository documents how to host the server and web client on Render (`render.yaml`, `docs/deploy-render.md`), but no public address of a running instance is documented.

## External services and integrations

Music Manager connects to the following services. Credentials are configured through environment variables or the app's settings; no values are stored in the repository.

- Google OAuth 2.0 and YouTube Data API v3 (`@googleapis/youtube`): YouTube sign-in, playlists, liked videos and search. Optional; needed only for YouTube library features.
- YouTube and SoundCloud media, through the yt-dlp tool: audio download for playback.
- YouTube Music internal search endpoint (undocumented): finds the official YouTube version of a track for the matching engine.
- SoundCloud API with OAuth 2.1: search, playback, playlists and likes. Optional; without credentials, search and playback use yt-dlp.
- Audius public API: search and playback without an account; an API key is optional.
- Deezer public API: search, metadata and 30-second previews; no account.
- LRCLIB: online lyrics lookup, asked for consent first; `LYRICS_ONLINE=off` disables it.
- Cover-art image hosts: fetched to compute theme colours; can be turned off in Settings.
- GitHub Releases: downloads and updates yt-dlp and, when needed, the deno runtime, with checksum verification. Can be disabled.
- Cloudflare Workers and D1 (self-deployed): accounts, sign-in and sync. Required to sign in.
- Render: optional website hosting.
- Anthropic's Claude Code GitHub Action: runs scheduled security-review and product-discovery workflows on the repository only, not inside the app.

Music Manager does not expose or connect to any MCP server, does not call a hosted AI model at runtime, and contains no analytics or telemetry SDK. Spotify, Apple Music and Tidal are not integrated.

## How AI was used

Music Manager was developed with AI used in two stages.

- Stage one, AI as a learning tool: the developer wrote the code personally and used Gemini to explain concepts and techniques they did not yet know, explicitly asking it not to write the code.
- Stage two, AI as an implementer: to speed up development, the developer moved to Claude Code and let it implement updates to the project. This work followed a roadmap and build phases the developer designed at the start of the project and updated along the way, and development was broken into small increments.

Review process: the developer configured Claude Code to always explain the reasoning behind every change. The developer reviews each change by reading its full explanation and then testing the result personally, in addition to the tests run after each update.

Automated agents: three Claude Code agents, defined in `.claude/agents/`, run through GitHub Actions. The Exploiter boots the app and attempts real exploits against it each week; The Clogger turns its findings into a prioritized remediation plan with a suggested fix for each; the Product Discovery agent compares the app with similar products every two weeks and writes a prioritized feature roadmap. Their reports open pull requests, and each finding or suggestion becomes a GitHub issue.

Secrets: the developer never pastes secrets into an AI tool; CI passes only the tokens the AI GitHub Action needs to run, through GitHub's encrypted repository secrets. The code worked on with AI contains no credentials.

## Known limitations

Music Manager has the following limitations, as stated in its README and documentation:

- Signing in requires the user's own cloud service (a Cloudflare Worker); the app has no local accounts. The account password cannot be recovered.
- It is single-instance by design: in-memory rate limiting, a local file cache and local SQLite mean it runs as one process and would need Redis, object storage or Postgres to scale horizontally as a web service.
- yt-dlp breaks whenever YouTube or SoundCloud change their sites. The SoundCloud fallback through yt-dlp reads SoundCloud's internal web API, which is outside its API Terms of Use. The matching engine depends on an undocumented YouTube Music endpoint that can change without notice.
- Connecting a SoundCloud account requires official API credentials, which SoundCloud issues only to Artist Pro accounts.
- YouTube playback needs a JavaScript runtime on the computer; without one, tracks may not play.
- Installers exist only for macOS (Apple Silicon) and Windows (x64), are not signed with a paid certificate, and trigger an operating-system warning on first launch.
- On macOS, `musicmanager://` sign-in links only work from the built app.
- When hosted on Render, YouTube often refuses playback to data-centre addresses, Local Files is off, and the audio cache does not persist.
- Spotify, Apple Music and Tidal are on hold; DRM playback inside the app is not planned.
