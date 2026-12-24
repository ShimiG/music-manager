# Music Manager: Product Discovery Report

Date: 2026-12-24
Repository: `ShimiG/music-manager`, branch `main`, HEAD `13f4fad` (v2.3.0 plus unreleased changes)
Author: product-discovery agent (scheduled two-weekly pass)
Previous report: `PRODUCT_DISCOVERY.md` (2026-09-07, items F1 to F15). No earlier findings file exists in `reports/product-discovery/`, so this is the first machine-readable run. Every idea below is new; the 2026-09-07 items that are still open are listed under "What changed" and are not filed again.

## 1. Summary

- Since 2026-09-07 the app grew from a YouTube player into a five-source player (YouTube, SoundCloud, Audius, Deezer, local files), with cloud sync on Cloudflare D1, a Now Playing view, LRCLIB lyrics, cover-based theming and a performance pass. Seven of the fifteen earlier ideas shipped in full or in part (playlists, repeat-one, lyrics, token refresh, JS runtime, one API client, Settings).
- The weakest area is now what happens *around* a track, not playback itself: the queue stops dead when it ends, a stream that drops mid-track halts the whole queue (`MusicContext.jsx:359`), and history keeps only the latest 50 distinct tracks (`historyController.js:46`), so the app cannot know what a user plays most.
- Comparables have moved on to listening comfort: Pear Desktop ships audio-compressor, crossfade, equalizer, picture-in-picture and taskbar controls as built-in plugins; Feishin added a mini player, ReplayGain and an EQ; Navidrome and Feishin offer rule-based smart playlists; Nuclear (now Tauri + React, like this app) imports and exports playlists.
- Cheap, verified data sources make "keep playing" feasible without new accounts: Deezer's public `/artist/{id}/radio` and `/artist/{id}/related` answer without a key (checked live), ListenBrainz LB Radio answers without a token, and YouTube Mix lists (`list=RD<videoId>`) are readable by the yt-dlp the app already ships.
- Recommended next, in order: auto-resume dropped streams (S), tray playback controls (S), playlist export (S), a play-count log with listening stats (M), auto playlists (S), radio when the queue ends (M), search all sources at once (M), mini player (S), cloud account self-service (M).

## 2. Assumptions

- **Product goal**: a personal desktop player that unifies several free sources and the user's own files under one account, for the owner and a small circle of hobbyist users. Taken from README.md and ROADMAP.md ground rules; no goal statement was passed in.
- **Constraints**: solo maintainer; no paid API tiers; stack fixed to React 19 + Vite, Express 5, `node:sqlite`, Tauri v2, yt-dlp + ffmpeg-static, Cloudflare Worker + D1; macOS and Windows desktop plus a hosted web build on Render.
- **On hold stays on hold**: Spotify, Apple Music and Tidal (Stages 2, 4, 5) are excluded because the owner has parked them pending subscriptions. Jamendo and Navidrome/Subsonic/Jellyfin are already planned in Stage 6, so they are not proposed again.
- **No usage data exists.** There is no analytics; the only telemetry is the local play report (`/api/system/plays`). Every impact score is a judgement from comparables and code reading, not measured demand. Idea N12 proposes how to gather it.
- **Terms**: offline downloads of YouTube or SoundCloud audio are out of scope (YouTube Terms of Service forbid downloading except where a download button is offered). Nothing below stores provider audio beyond the existing transcode cache.

## 3. Current feature inventory

| Capability | Implemented in | State |
|---|---|---|
| Cloud account sign-in (one account, JWT session) | `controllers/cloudController.js`, `client/src/components/AuthScreen.jsx` | shipped |
| YouTube: connect, playlists, likes, search (Data API `search.list`) | `providers/youtube.js`, `controllers/authController.js` | shipped; search still spends API quota |
| Google token auto-refresh | `controllers/authController.js`, `services/connections.js` | shipped (was F7) |
| SoundCloud: API or yt-dlp search/playback, likes, playlists | `providers/soundcloud.js`, `controllers/soundcloud/` | shipped |
| Audius search and playback, no account | `providers/audius.js` | shipped; library not yet |
| Deezer search, full track via YouTube match, else preview | `providers/deezer.js`, `controllers/deezerController.js` | shipped |
| Local files: folders, tags, search, direct FLAC/WAV | `services/localLibrary.js`, `controllers/localController.js` | shipped; no embedded cover art, no native folder picker |
| Match engine with "Wrong match?" override and reports | `services/matcher/`, `controllers/matchController.js` | shipped |
| Search per source (one source at a time) | `client/src/components/SearchView.jsx` | shipped |
| Custom playlists: create, add, delete, remove track | `controllers/playlistController.js`, `AddToPlaylist.jsx`, `DeletePlaylist.jsx` | shipped; no rename, reorder, import or export |
| Queue: play, add to queue, shuffle, repeat one track | `client/src/context/MusicContext.jsx` | shipped; no repeat-all, no reorder, not persisted |
| Queue end | `MusicContext.jsx` `playNext` | stops; nothing follows |
| Dropped stream handling | `MusicContext.jsx:355-363` | halts the queue on a premature `ended` |
| History ("Recently Played") | `controllers/historyController.js` | shipped; deduplicated, capped at 50 rows per user |
| Now Playing view, lyrics (local `.lrc`, tags, LRCLIB opt-in) | `NowPlayingView.jsx`, `Lyrics.jsx`, `services/lyrics.js` | shipped (was F3) |
| Cover-based theming | `services/artworkColors.js`, `hooks/useArtworkTheme.js` | shipped |
| Audio quality setting (96/128/256 kbps) | `controllers/transcode.js` | shipped |
| OS media keys / lock-screen controls | `navigator.mediaSession` in `MusicContext.jsx` | shipped |
| Desktop tray | `src-tauri/src/main.rs` `build_tray` | partial: show, hide, quit only |
| Settings: Accounts, System (yt-dlp/ffmpeg health, log) | `SettingsView.jsx`, `AccountsPanel.jsx`, `SystemPanel.jsx` | shipped (was F11) |
| yt-dlp JS runtime fetch and self-update | `services/jsRuntimeFetch.js`, `services/ytdlp.js` | shipped (was F9) |
| Cloud sync of playlists and history across computers | `services/cloud/`, `cloud/` Worker | built; real-account run open |
| Cloud account: change password, delete account | none | not built (ROADMAP Stage 9) |
| App auto-update | none (no `tauri-plugin-updater` in `Cargo.toml`) | not built (was F14) |
| Hosted web build | `render.yaml`, `services/hosting.js` | shipped |

Architectural facts that constrain features:
- Audio plays through one `<audio>` element fed by `/stream` on the local Express server (a different origin from the Tauri webview), so any Web Audio processing needs CORS on `/stream` and `crossorigin` on the element.
- Every server-side transcode already runs through ffmpeg (`controllers/transcode.js`), so loudness filters can be applied server-side, at the cost of a separate cache key.
- The server listens on 127.0.0.1 only; anything that needs a second device needs a security design first (the reason #40 was shelved).
- History is a "recently played" list, not a log. Anything that counts plays needs a new table.

### What changed since the 2026-09-07 report

| Earlier item | Now |
|---|---|
| F1 Custom playlists end-to-end | Shipped: create, add from any row, delete, remove track (#61, #97, #118). Rename and reorder still open. |
| F2 Repeat, play next, reorder, persistence | Partial: repeat-one shipped. Repeat-all, queue reorder and persistence still open. |
| F3 Synced lyrics | Shipped (#72). |
| F7 Token auto-refresh | Shipped; the hourly logout is gone. |
| F9 JS runtime for yt-dlp | Shipped (#94, #100), with a yt-dlp updater. |
| F10 One API client | Shipped (`client/src/utils/api.js`, `VITE_API_BASE`). |
| F11 Settings screen | Shipped (#74, #70). |
| F8 Quota-free search | Open for YouTube (`search.list` still used); less urgent now that SoundCloud, Audius, Deezer and local search cost no quota. |
| F4 Shortcuts, F5 Sleep timer, F6 SponsorBlock, F12 Import, F13 Scrobbling, F14 Auto-update, F15 Discord | Open. Not repeated here; they remain valid as written in `PRODUCT_DISCOVERY.md`. |

New since then and not foreseen in the earlier report: Audius, Deezer, local files, cloud sync, the hosted web build, and the performance stage.

## 4. Gap analysis

Legend: Y = has it, P = partial, N = no, ? = unverified.

| Capability | Music Manager | Pear Desktop | Feishin | Spotube | Nuclear | Navidrome (web UI + server) |
|---|---|---|---|---|---|---|
| Several sources in one app | Y (5) | N (YouTube Music) | P (one server type at a time) | Y (plugins) | Y (plugins) | N (own files) |
| Continue with similar music when queue ends | N | Y (YouTube Music autoplay; plugin to disable) | ? | ? | P (similar artists shown) | ? |
| Search all sources at once | N | n/a | n/a | ? | ? | n/a |
| Volume normalization | N | Y (`audio-compressor`) | Y (ReplayGain) | ? | ? | Y (ReplayGain tags) |
| Crossfade or gapless | N | Y (`crossfade`) | P (gapless preload; crossfade requested, #1859) | ? | ? | ? |
| Equalizer | N | Y (`equalizer`) | Y (mpv EQ) | ? | ? | n/a |
| Mini player / picture-in-picture | N | Y (`picture-in-picture`) | Y (#2506) | ? | ? | n/a |
| Taskbar or tray playback controls | P (OS media keys only) | Y (`taskbar-mediacontrol`) | ? | ? | ? | n/a |
| Playlist export | N | N | ? | ? | Y | ? (imports M3U; export unverified) |
| Smart or rule-based playlists | N | N | Y (Navidrome editor) | N | N | Y (`.nsp`, beta) |
| Play counts / listening stats | N (50-row recent list) | N | Y (from server) | ? | ? | Y (`playcount`, `lastplayed`) |
| Synced lyrics | Y | Y (`synced-lyrics`) | Y | Y | Y | P |
| User-correctable cross-source match | Y | N | N | N | N | N |
| Cross-computer sync under one account | Y | N | Y (server) | N | N | Y (server) |

Observations:
1. **The gap moved from "basics missing" to "sessions end too soon".** In September, playlists and repeat were missing. Now the core works, but a session ends when the queue ends or when a stream drops. Every comparable that streams from a catalog keeps playing. This is the largest remaining difference in a typical listening session.
2. **Music Manager has no memory of what a user likes.** History is deduplicated and capped at 50, so "most played", stats, smart playlists and a good radio seed are all impossible. One small table unlocks three ideas (N3, N9, and better seeds for N1).
3. **Listening comfort is where comparables invest.** Pear Desktop's built-in plugin list includes `audio-compressor`, `crossfade`, `equalizer`, `picture-in-picture`, `taskbar-mediacontrol` and `skip-silences`. Feishin's tracker shows mini player, EQ and ReplayGain work shipped and still being fixed. With five sources of different loudness, normalization matters more here than in a single-source app.
4. **The differentiators still hold.** No comparable combines several catalogs with local files, a correctable matcher and account-level sync. Searching all sources at once (N2) and a cross-source radio (N1) are the features that make the multi-source design visible to a user.
5. **Platform risk is unchanged in kind.** yt-dlp kept shipping YouTube player fixes through 2026 (tv player JS default in 2026.02.04, more player JS variants in 2026.02.21, PO-token fixes in 2026.06.09), and reports of YouTube forcing SABR for the web client continue (unverified in scope). Features that depend on YouTube should degrade to Deezer, Audius or SoundCloud rather than fail.

## 5. Feature ideas

Scores are 1 to 5; risk and time to delivery are inverted (5 = low risk, fast). Weighted = impact 30%, alignment 25%, feasibility 20%, time 15%, risk 10%.

### 5.1 User value

**N1. Radio: keep playing similar music when the queue ends** (`autoplay-radio`)
When the last queued track ends, append 10 to 20 related tracks and keep going, with a "Radio" toggle in the queue and a "Start radio" item on each track row. Seeds by source: YouTube uses the Mix list `list=RD<videoId>` read with the bundled yt-dlp (`--flat-playlist`); Deezer uses the public `/artist/{id}/radio`; others fall back to Deezer by artist name, then play through the existing match engine. Tracks already played in the session are skipped.
- User problem: listening stops in silence when the queue runs out, which forces the user back to the window.
- Evidence: YouTube Music, which Pear Desktop wraps, autoplays by default (Pear even ships a `disable-autoplay` plugin). Deezer `/artist/27/radio` and `/artist/27/related` returned tracks without a key (checked live 2026-12-24). LB Radio on ListenBrainz answered with HTTP 200 without a token.
- Scores: impact 5, feasibility 3, alignment 5, risk 3, time 3. Weighted 4.10.

**N2. Search all sources at once** (`unified-search`)
An "All" chip in the SourcePicker that queries every searchable, connected source in parallel through the existing `/api/search/:source`. Results appear in sections by source as each one answers (no waiting for the slowest), each capped at 5 with "More from SoundCloud". A failed source shows one line, not an error page.
- User problem: to find a song the user must guess which service has it and search up to five times.
- Evidence: the multi-source design is the product's main differentiator (README, ROADMAP ground rules), yet search shows one source at a time (`SearchView.jsx:11`). Single-source comparables do not need this, so it is a differentiator rather than parity.
- Scores: impact 4, feasibility 4, alignment 5, risk 4, time 3. Weighted 4.10.

**N3. Play-count log and listening stats** (`listening-stats`)
Add a `plays(user_id, track_id, played_at, seconds_played, source)` table, written when a track has played for 30 s or half its length, synced like history. A Stats view shows top tracks, top artists and top sources for 4 weeks, 6 months and all time, plus total listening time. History stays as it is.
- User problem: the app cannot answer "what do I listen to most", and nothing in it learns from listening.
- Evidence: history is deduplicated and capped at 50 rows (`historyController.js:39-51`). Navidrome keeps `playcount` and `lastplayed` per track and builds playlists on them. ListenBrainz offers a yearly "Year in Music" page.
- Scores: impact 4, feasibility 4, alignment 4, risk 5, time 4. Weighted 4.10.

**N4. Even out volume between tracks and sources** (`loudness-normalization`)
A "Normalize volume" switch (on by default) that applies EBU R128 loudness normalization in the existing ffmpeg transcode (`loudnorm` single-pass, target about -14 LUFS), with its own cache key suffix. Local files with ReplayGain tags use the tag gain on the client instead of transcoding.
- User problem: a quiet SoundCloud upload followed by a loud YouTube master makes the user reach for the volume on every track.
- Evidence: Pear Desktop ships `audio-compressor`; Feishin ships ReplayGain (#2747, #2758). Pear users also ask to turn normalization off (#954, #3386), so a switch is needed.
- Scores: impact 4, feasibility 3, alignment 4, risk 3, time 3. Weighted 3.55.

**N5. Crossfade between tracks** (`crossfade`)
Optional crossfade of 1 to 12 s using a second `<audio>` element that starts the next (already prepared) track while the first fades out. Off by default; disabled for consecutive tracks of the same album from local files.
- User problem: hard stops and silent gaps between tracks in a mix.
- Evidence: Pear Desktop's `crossfade` plugin; Feishin crossfade request #1859. Pear's own crossfade breaks on YouTube changes (#4775), which shows the risk.
- Scores: impact 3, feasibility 2, alignment 3, risk 2, time 2. Weighted 2.55.

**N11. Equalizer with presets** (`equalizer`)
A 10-band equalizer with presets (Flat, Bass, Vocal, Treble) and a preamp, built with Web Audio `BiquadFilterNode`s. Needs `Access-Control-Allow-Origin` on `/stream` and `crossOrigin="anonymous"` on the audio element, otherwise the graph outputs silence.
- User problem: cheap headphones or laptop speakers need tone adjustment; today the user needs an OS-level tool.
- Evidence: Pear Desktop `equalizer` plugin; Feishin EQ request #1013 and fix #2654.
- Scores: impact 3, feasibility 3, alignment 3, risk 3, time 3. Weighted 3.00.

### 5.2 Technical feasibility (cheap wins)

**N10. Resume a stream that drops mid-track** (`stream-auto-resume`)
When `ended` fires more than 3 s before the known duration, reload the same track from the last position (the server already supports seek by offset) up to two times, then skip to the next track with a toast, instead of halting the queue. Record each resume in the play report.
- User problem: a network blip or a yt-dlp hiccup ends the listening session; the user finds silence and a stopped queue.
- Evidence: `MusicContext.jsx:359-362` logs "Stream dropped prematurely ... Halting queue". The performance plan already records drop reasons in the play report, so the fix can be measured.
- Scores: impact 4, feasibility 4, alignment 5, risk 4, time 5. Weighted 4.40.

**N6. Playback controls in the tray menu** (`tray-controls`)
Add "Now playing: Title by Artist" (disabled label), Play/Pause, Next, Previous and "Like" to the existing tray menu in `src-tauri/src/main.rs`; the webview emits state changes to Rust and the menu items emit events back. The tooltip shows the current track.
- User problem: the window hides to the tray when closed, but the tray cannot control playback; the user must reopen the window to skip.
- Evidence: `build_tray` has only Show, Hide and Quit. Pear Desktop ships `taskbar-mediacontrol`.
- Scores: impact 3, feasibility 5, alignment 4, risk 5, time 5. Weighted 4.15.

**N8. Export a playlist to M3U8, JSPF or CSV** (`playlist-export`)
An "Export" action on custom, local-folder and service playlists that writes M3U8 (local paths for local tracks, source URLs otherwise), JSPF (XSPF in JSON, used by ListenBrainz) or CSV (title, artist, album, duration, source, URL). Desktop uses a save dialog; web downloads a file.
- User problem: playlists built here are locked in; there is no backup a user can read or take to another player.
- Evidence: Nuclear lists playlist import and export; Navidrome reads M3U playlists from the library (export unverified). Pairs with the open F12 import from the earlier report.
- Scores: impact 3, feasibility 5, alignment 4, risk 5, time 5. Weighted 4.15.

**N7. Compact mini player window** (`mini-player`)
A small always-on-top window (about 360 x 96) with cover, title, play/pause, next and a seek bar, toggled from the player bar and the tray. Implemented as a second Tauri webview route that shares state through Tauri events; not available in the web build.
- User problem: users who work in other apps want controls visible without the full window.
- Evidence: Pear Desktop `picture-in-picture` plugin; Feishin mini player (#347 request, #2506 implementation).
- Scores: impact 3, feasibility 4, alignment 4, risk 4, time 4. Weighted 3.70.

**N9. Auto playlists: Most played, Recently added, Not played lately** (`auto-playlists`)
Three built-in, read-only playlists in the Library computed from the N3 play log and `local_tracks`: Most played (last 90 days, top 50), Recently added (local files, last 30 days) and Not played lately (played 5+ times, not in 60 days). No rule editor in this step.
- User problem: rediscovering music the user already likes requires scrolling history or folders.
- Evidence: Navidrome smart playlists use `playcount`, `lastplayed` and `dateadded` with examples like "Recently Played" and "Overplayed Favorites"; Feishin has a smart playlist editor for Navidrome.
- Scores: impact 4, feasibility 4, alignment 4, risk 5, time 4. Weighted 4.10.

### 5.3 Business impact (adoption, trust, learning)

**N13. Cloud account self-service: change password, export my data, delete account** (`cloud-account-self-service`)
Settings → Accounts gains "Change password", "Download my data" (JSON of playlists, history, plays, settings, connections without tokens) and "Delete cloud account" (confirm by typing the account name; deletes D1 rows and revokes stored provider tokens). Extends the "Not built" list in ROADMAP Stage 9.
- User problem: a user who wants to leave, or who suspects a leaked password, must ask the owner.
- Evidence: ROADMAP Stage 9 lists "changing the cloud password; deleting the cloud account from the app" as not built. Holding Google and SoundCloud tokens in the cloud makes a delete path part of being trustworthy to a second user.
- Scores: impact 3, feasibility 4, alignment 4, risk 4, time 4. Weighted 3.70.

**N12. Opt-in usage counters and in-app feedback** (`usage-insights`)
An off-by-default switch that keeps anonymous local counters (sessions, plays per source, searches per source, queue-end events, drops, feature use) and shows them in Settings → System with "Copy report". After the 10th session, a single dismissible "What is missing?" box stores the answer locally for the user to send. Nothing is sent automatically.
- User problem: the owner cannot tell which features users rely on, so every priority in this report is a guess.
- Evidence: Section 2 assumption; the earlier report's implementation notes proposed an events table that was never built. The play report (`/api/system/plays`) shows the pattern already works for playback.
- Scores: impact 2, feasibility 4, alignment 4, risk 5, time 4. Weighted 3.50.

### Score table

| Id | Idea | Impact | Feas. | Align. | Risk | Time | Weighted |
|---|---|---|---|---|---|---|---|
| N10 | Resume dropped streams | 4 | 4 | 5 | 4 | 5 | 4.40 |
| N6 | Tray playback controls | 3 | 5 | 4 | 5 | 5 | 4.15 |
| N8 | Playlist export | 3 | 5 | 4 | 5 | 5 | 4.15 |
| N3 | Play log and stats | 4 | 4 | 4 | 5 | 4 | 4.10 |
| N9 | Auto playlists | 4 | 4 | 4 | 5 | 4 | 4.10 |
| N1 | Radio at queue end | 5 | 3 | 5 | 3 | 3 | 4.10 |
| N2 | Search all sources | 4 | 4 | 5 | 4 | 3 | 4.10 |
| N7 | Mini player | 3 | 4 | 4 | 4 | 4 | 3.70 |
| N13 | Cloud account self-service | 3 | 4 | 4 | 4 | 4 | 3.70 |
| N4 | Loudness normalization | 4 | 3 | 4 | 3 | 3 | 3.55 |
| N12 | Usage insights | 2 | 4 | 4 | 5 | 4 | 3.50 |
| N11 | Equalizer | 3 | 3 | 3 | 3 | 3 | 3.00 |
| N5 | Crossfade | 3 | 2 | 3 | 2 | 2 | 2.55 |

## 6. Prioritized roadmap

Rubric: weighted score as above; ties go to the item that unblocks others. Cut-off: 3.70. Items below it (N4, N12, N11, N5) are filed as issues but not scheduled.

1. **N10 Resume a stream that drops mid-track** (S, 4.40). The cheapest fix for the most disruptive failure: the session stops today. Depends on: nothing.
2. **N6 Tray playback controls** (S, 4.15). The window already hides to the tray; making the tray useful is a few menu items and two events. Depends on: nothing.
3. **N8 Playlist export** (S, 4.15). Gives users a backup and a way out, which builds trust before inviting more users. Depends on: nothing; pairs with open F12 import.
4. **N3 Play-count log and listening stats** (M, 4.10). Placed before the other 4.10 items because it unblocks N9 and gives N1 better seeds. Depends on: nothing; cloud sync of the new table follows the history pattern.
5. **N9 Auto playlists** (S, 4.10). Turns the play log into something users see every day. Depends on: N3.
6. **N1 Radio when the queue ends** (M, 4.10). Highest user impact on the list; after N10, the main reason a session stops. Depends on: nothing; better seeds after N3.
7. **N2 Search all sources at once** (M, 4.10). Makes the multi-source design visible at the first search. Depends on: nothing.
8. **N7 Mini player** (S, 3.70). Parity with Pear Desktop and Feishin; reuses the tray events from N6. Depends on: N6 (shared state events).
9. **N13 Cloud account self-service** (M, 3.70). Required before a second person trusts the cloud with their tokens. Depends on: nothing; the data export shares code with N8.

Not scheduled: N4 (needs a cache-key decision and listening tests), N12 (do it if the owner wants data before Q2), N11 and N5 (need CORS on `/stream` and a second audio element; revisit after N4).

## 7. Acceptance criteria and success metrics

No usage data exists, so metrics are measured with the local play report today, or with N12 counters once built.

**N10 Resume dropped streams**
- [ ] An `ended` event more than 3 s before the known duration reloads the same track at the last position.
- [ ] At most two resumes per track; on the third drop the player moves to the next track and shows a toast.
- [ ] Repeat-one still repeats only after a real end.
- [ ] Each resume is recorded in the play report with source and position.
- [ ] Unit test covering drop, resume, give-up, and normal end.
- Metrics: queue halts caused by drops fall to 0 (play report, two weeks); at least 80% of drops recover on the first resume.

**N6 Tray controls**
- [ ] The tray menu shows the current track title and artist, Play/Pause, Next and Previous.
- [ ] Menu actions work while the window is hidden.
- [ ] The Play/Pause label follows the real state within 1 s.
- [ ] Works on macOS and Windows CI builds.
- Metrics: manual check on both platforms; tray action counter in N12 if built.

**N8 Playlist export**
- [ ] Export is available on custom, local-folder and service playlists.
- [ ] M3U8, JSPF and CSV files open in VLC, ListenBrainz import and a spreadsheet respectively.
- [ ] Local tracks use absolute paths in M3U8; other tracks use their source URL.
- [ ] Titles with commas, quotes and non-Latin characters round-trip in CSV (test).
- Metrics: a 500-track playlist exports in under 2 s; zero malformed-file reports.

**N3 Play log and stats**
- [ ] A play is logged once after 30 s or half the track, whichever comes first.
- [ ] The `plays` table syncs to the cloud like history and survives a reinstall with cloud sign-in.
- [ ] The Stats view shows top tracks, artists and sources for 4 weeks, 6 months, all time, plus total time.
- [ ] Existing history behaviour is unchanged.
- Metrics: Stats view loads in under 300 ms with 50,000 plays (test fixture); logged plays match play report starts within 5%.

**N9 Auto playlists**
- [ ] Most played, Recently added and Not played lately appear in the Library and play like other playlists.
- [ ] They are read-only and hidden when empty.
- [ ] Lists refresh on open, not on every play.
- Metrics: at least one auto playlist non-empty for a user with 100 plays; query time under 100 ms.

**N1 Radio at queue end**
- [ ] With Radio on, the queue gains 10 to 20 tracks before the last track ends; no gap longer than the normal track change.
- [ ] "Start radio" on a track row replaces the upcoming queue with radio tracks.
- [ ] No track played in the last 50 plays or the current session is added.
- [ ] If the seed source fails, the Deezer fallback is used; if all fail, playback stops with a toast saying why.
- [ ] Radio tracks are marked in the queue and can be removed.
- Metrics: at least 90% of queue ends with Radio on continue playing (play report); radio tracks skipped in under 30 s stay below 40%.

**N2 Search all sources**
- [ ] "All" appears first in the SourcePicker when two or more sources can search.
- [ ] Each section renders as soon as its source answers; a slow or failed source does not block others.
- [ ] Sources needing a connection that is missing are skipped with a one-line note.
- [ ] "More from X" switches to that single source with the same query.
- Metrics: first section visible in under 1.5 s on a normal connection; share of searches using "All" (N12) above 50% after a month.

**N7 Mini player**
- [ ] Toggle from the player bar and the tray opens an always-on-top compact window; the main window hides.
- [ ] Controls and seek bar stay in sync with the main player.
- [ ] Window position is remembered.
- [ ] Not shown in the web build.
- Metrics: manual check on macOS and Windows; no extra server process or second audio element.

**N13 Cloud account self-service**
- [ ] Change password requires the current password and signs out other sessions.
- [ ] "Download my data" returns JSON with playlists, history, plays and settings, and no tokens or password hashes.
- [ ] "Delete cloud account" requires typing the account name, deletes all D1 rows for the user, and signs out.
- [ ] Worker routes are rate-limited and covered by tests.
- Metrics: zero owner-assisted account deletions after release; export completes in under 5 s for 10,000 rows.

## 8. Implementation notes

- **N1 seeds**: YouTube: `yt-dlp --flat-playlist -J "https://www.youtube.com/watch?v=<id>&list=RD<id>"`, drop the seed, keep the first 20. Deezer: `/track/{id}` for the artist id, then `/artist/{id}/radio`. Audius, SoundCloud and local: search Deezer by artist name and take the first artist. Play Deezer tracks through the existing match path so they are full tracks. Cache the radio list per seed for an hour.
- **N3 sync**: give `plays` a cross-computer id like the other synced tables (`docs/cloud-data.md`), append-only, so merging is a union.
- **N4 cache**: a `_ln` suffix on the cache key, like the quality suffixes `_q96` and `_q256`, keeps normalized and raw audio apart. Single-pass `loudnorm` keeps time to first sound close to today; measure it with the play report before turning it on by default.
- **N6 and N7 events**: one `player-state` event from the webview (track, isPlaying, position every 5 s) serves both the tray and the mini player.
- **N11 and N5 CORS**: `/stream` is on 127.0.0.1; adding `Access-Control-Allow-Origin` for the Tauri origin only keeps the media token model unchanged. Test in WKWebView first.
- **Data to gather**: N12 counters for queue-end events (sizes N1), searches per source and per session (sizes N2), and drop counts (validates N10). Until then, the play report already holds drops and start times.
- **Out of scope by terms**: saving YouTube or SoundCloud audio for offline use.

## 9. Sources

- Pear Desktop repository and built-in plugin list: https://github.com/pear-devs/pear-desktop, https://api.github.com/repos/pear-devs/pear-desktop/contents/src/plugins
- Pear Desktop issues: https://github.com/pear-devs/pear-desktop/issues/954, https://github.com/pear-devs/pear-desktop/issues/3386, https://github.com/pear-devs/pear-desktop/issues/4775
- Feishin repository: https://github.com/jeffvli/feishin
- Feishin issues and pull requests: https://github.com/jeffvli/feishin/issues/347, https://github.com/jeffvli/feishin/pull/2506, https://github.com/jeffvli/feishin/issues/1013, https://github.com/jeffvli/feishin/pull/2654, https://github.com/jeffvli/feishin/issues/1859, https://github.com/jeffvli/feishin/issues/2747, https://github.com/jeffvli/feishin/pull/2758
- Spotube repository: https://github.com/KRTirtho/spotube
- Nuclear repository: https://github.com/nukeop/nuclear
- Navidrome smart playlists: https://www.navidrome.org/docs/usage/features/smart-playlists/
- Deezer API (artist radio and related, checked live): https://developers.deezer.com/api/artist, https://api.deezer.com/artist/27/radio, https://api.deezer.com/artist/27/related
- ListenBrainz LB Radio API (checked live): https://api.listenbrainz.org/1/lb-radio/artist/8f6bd1e4-fbe1-4f50-aa9b-94c450ec0f11
- ListenBrainz Year in Music: https://listenbrainz.org/my/year-in-music/
- YouTube Mix list format with yt-dlp: https://forum.endeavouros.com/t/any-way-to-download-the-contents-of-a-youtube-mix/71147
- yt-dlp releases and YouTube changes: https://github.com/yt-dlp/yt-dlp/releases, https://src.opensuse.org/pool/yt-dlp/pulls/4/files, https://github.com/yt-dlp/yt-dlp/issues/15012
- Tauri v2 updater plugin: https://v2.tauri.app/plugin/updater/
- Web Audio `createMediaElementSource`: https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/createMediaElementSource
