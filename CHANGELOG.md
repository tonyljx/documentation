# Changelog

## 2026-12-02 (v1.4.0)

### Added

- Published bilingual documentation (`models/`, `zh/models/`, `api-reference/endpoint/submit-*`, `zh/api-reference/endpoint/submit-*`), navigation entries in `docs.json`, home catalog cards (`index.mdx`, `zh/index.mdx`), pricing tables (`pricing.mdx`, `zh/pricing.mdx`), agent-guide coverage, and generated OpenAPI 3.0.3 submit paths and request schemas (`v1.4.0`) for **50 new public models**:
  - **24 Image models**: `nano-banana-2.1`, `imagen-4`, `gpt-image-2.6`, `grok-imagine-image-2`, `midjourney`, `muse-image`, `hunyuan-image-3.5`, `flux-2-max`, `flux-3-image`, `flux-3-klein`, `ideogram-v3`, `ideogram-character`, `recraft-remove-background`, `recraft-crisp-upscale`, `kling-v4-image`, `minimax-h3-image`, `seedream-5.5`, `seedream-5-lite`, `seedream-5-flash`, `qwen-image-3.0`, `qwen-image-3.0-pro`, `wan-2.7-image`, `wan-2.7-image-pro`, `z-image-turbo`.
  - **26 Video models**: `pixverse-v6-max`, `gemini-omni-1.2-flash`, `gemini-omni-video`, `minimax-h3`, `hailuo-2.3`, `muse-video`, `flux-3-video`, `magi-2`, `skyreels-v4`, `seedance-2.0`, `seedance-2.0-fast`, `seedance-2.5`, `seedance-2.5-flash`, `kling-v4`, `kling-v4-flash`, `kling-video-o1`, `ltx-2.5-pro`, `ltx-2.5-fast`, `wan-3.0`, `wan-3.0-prime`, `wan-2.7`, `wan-2.2-speech-to-video`, `happyhorse-1.1`, `vidu-q4`, `vidu-q3-pro`, `vidu-q3-turbo`.
- Extended `scripts/check-openapi-contract.mjs` to assert OpenAPI schemas, navigation bindings, and envelope/JSON cleanliness across all 72 public models.

### Changed

- Upgraded **GPT Image 2** (`gpt-image-2`) documentation, agent request schema snippet, and OpenAPI schema with `resolution` (`1K` = 9, `2K` = 24, `4K` = 34 credits) and `aspect_ratio` options alongside legacy 1K `size` presets.
- Upgraded **Grok Imagine Video 1.5** (`grok-imagine-video-1.5`) documentation and OpenAPI schema with `1080p` (`68` credits/s) and `first_frame_image` / `last_frame_image` controls.
- Synced documented credit tiers for **GPT Image 2.5** (`14 / 47 / 62`), **Seedream 5.0 Pro** (`54 / 54 / 108`), **Seedance 2.0 Mini** (`30 / 64` cr/s), and **Gemini Omni Flash** (`485 / 647 / 808 / 970` and `1,131 / 1,293 / 1,454 / 1,616`).

## 2026-12-01

### Removed

- Retired **Seedance 1.5 Pro** (`seedance-1.5-pro`): the backend now rejects submissions with `503 model_unavailable` and hides it from `/pricing`. Removed its EN/ZH model and endpoint pages, navigation entries, home cards, pricing section, agent-guide mentions, OpenAPI path and `Seedance15ProSubmitRequest` schema, and added it to `retiredModelKeys`.
- Added Mintlify `redirects` from the four old `seedance-1.5-pro` URLs to the matching Seedance 2.0 Mini pages, and a dated EN/ZH changelog entry with migration notes. The contract check now ignores `redirects` when it scans `docs.json` for retired keys.

## 2026-11-12

### Added

- Rewrote `/introduction` and `/zh/introduction` into a bilingual API Overview & 60-second Quickstart, replacing leftover Mintlify starter boilerplate.
- Documented `GET /v1/models`, `GET /pricing?locale=zh`, `GET /pricing/metrics`, `GET /api/v1/task/{task_id}`, `Idempotency-Key` submit headers, enriched `GET /api/v1/credits/balance` fields (`free_credits`, `paid_credits`, `usd_equivalent`), structured `402 insufficient_credits` fields (`balance`, `required`, `shortfall`, `billing_url`), `409` idempotency codes, `422 content_policy_violation`, `503 moderation_unavailable`, and `Retry-After` headers across EN/ZH pages and `api-reference/openapi.json` (`v1.3.0`).

### Fixed

- Synced **GPT Image 2.5** documented tiers from `13 / 21 / 32` to live `/pricing` catalog values (`15 / 24 / 35` credits per image) across pricing, model, and submit endpoint pages in both languages, and added missing `GPT Image 2` / `GPT Image 2.5` cards to `index.mdx` and `zh/index.mdx`.
- Replaced dead `https://dashboard.wizzx.ai` links with `https://wizzx.ai/dashboard/api-keys` and `https://wizzx.ai/dashboard/billing`, removed Mintlify starter social links from `docs.json`, and removed internal `provider_key` / `provider_task_id` fields from OpenAPI `TaskSubmitData`.

## 2026-10-15

### Fixed

- After a production smoke test: `concat` sources are `extend` tasks only (submit-music EN/ZH, model pages, OpenAPI manifest); `create-voice` returns `persona_id` and can be referenced as `persona_task_id` (submit-music, task-status, OpenAPI `persona_task_id` / `result.persona_id`); `result.data` is now described as a raw fallback. Public changelogs list the same-day fixes, including lyrics results and readable task errors.

### Added

- Documented Suno music actions (`POST /api/v1/music/{action}`, 33 actions) in a new bilingual endpoint page (`api-reference/endpoint/submit-music`, `zh/...`) with shared fields, custom/inspiration mode rules, source-track referencing rules, per-action field tables grouped as Creation / From an existing track / Editing / Analysis and export, worked multi-step examples, and errors. Added it to both API reference navigation groups.
- Documented the structured `result` object of `POST /api/v1/task/status` for music tasks (tracks, lyrics, style, files, video_url, bpm, persona_id, model_id, midi, aligned_lyrics, data) on both task-status pages, alongside a success-response example; `result_urls` is unchanged.
- Documented the `music_action_not_found` 404 error code in both languages.
- OpenAPI: added a `musicActions` list (accepted and required fields, source rule, result, example per action) and `musicStemTypes` to `scripts/openapi-model-manifest.mjs`; the generator now publishes `POST /api/v1/music/{action}` with an `action` enum and per-action examples, the `MusicActionRequest` schema with an `x-wizzx-music-actions` field map, `MusicTaskResult` and its item schemas, `TaskStatusData.result`, and `TaskSubmitData.action`. `scripts/check-openapi-contract.mjs` asserts the action list, field coverage, examples, and the new navigation pages.

### Changed

- Rewrote the bilingual Suno model page around music actions: capability overview, extended `generate` parameters, `result.tracks`, chaining tracks, and per-action credits. The legacy `submit-suno` pages now state that `POST /api/v1/task/submit/suno` equals `generate`, and `SunoSubmitRequest` accepts the new `generate` fields.
- Replaced the two Suno pricing rows with a per-action table (credits only) on both pricing pages, and updated home cards, agent guides (endpoint table, copyable instruction, music rule), and changelogs.

## 2026-09-30

### Added

- Added bilingual GPT Image 2.5 (`gpt-image-2.5`) model and endpoint pages, navigation, pricing rows (1K/2K/4K = 13/21/32 credits per image), agent-guide mention, and the `GPTImage25SubmitRequest` OpenAPI schema and submit path.
- Added bilingual Seedream 5.0 Pro (`seedream-5-pro`, ByteDance) model and endpoint pages, navigation, home cards, pricing rows (1K/1.5K = 44, 2K = 89 credits per image), changelog entry, agent-guide mention, and the `Seedream5ProSubmitRequest` OpenAPI schema and submit path (one reference image max, 10 aspect ratios plus `auto`, JPEG/PNG output).
- Documented the `model_unavailable` 503 error code, including when not to retry.
- Added bilingual model and endpoint pages, navigation, home cards, pricing rows, agent-guide coverage, OpenAPI schemas, and manifest entries for Kling v3 (`kling-v3`), Kling v3 Omni (`kling-v3-omni`), Seedance 2.0 Mini (`seedance-2.0-mini`), PixVerse V6 (`pixverse-v6`), Grok Imagine Video 1.5 (`grok-imagine-video-1.5`), Gemini Omni Flash (`gemini-omni-flash`), Wan 2.6 Flash (`wan-2.6-flash`), Qwen Image 2.0 / 2.0 Pro (`qwen-image-2.0`, `qwen-image-2.0-pro`, shared `QwenImage2SubmitRequest`), and Suno (`suno`, first public music model, new Audio Generation navigation group).
- Documented Veo 3.1 Quality (`veo3_quality`): 1,924 / 1,924 / 2,885 credits per video at 720p / 1080p / 4K, 6 or 8 seconds only, no reference-to-video. The OpenAPI schema, agent JSON Schema snippet, bilingual Veo pages, and pricing were updated.
- Extended `scripts/check-openapi-contract.mjs` with assertions for every new schema, the Veo Quality branch, and the now-public `seedream-5-pro` (previously asserted absent).

### Changed

- The hidden legacy `wan-2-6` endpoint now documents 720p only (97 credits/s) in its bilingual pages and in the generated OpenAPI schema/examples; 1080p is no longer offered.
- The Veo 3.1 guide's empty Sources section now links to Google DeepMind.

### Removed

- Took Runway Gen-3 (`runway-gen3`) off every current public surface after the backend stopped accepting new submissions (HTTP 503 `model_unavailable`) and hid it from `/pricing`: English and Chinese model and endpoint pages, navigation, home cards, pricing tables, agent guides, and the generated OpenAPI path and schema. `runway-gen3` is now a retired key in the OpenAPI manifest. Dated changelog history is preserved.

## 2026-09-04

### Changed

- Removed the two retired ElevenLabs TTS models from the bilingual public catalog, pricing, navigation, model and endpoint pages, agent guidance, and generated OpenAPI documentation while leaving dated history intact.
- Added cross-repository model-offboarding rules so future backend availability changes include a complete public-documentation audit.

## 2026-08-18

### Added

- Added `veo3_lite` to the existing Veo 3.1 submit API, including 720p, 1080p, and 4K request schemas, examples, bilingual guides, and agent-safe JSON Schema/OpenAPI entrypoints.
- Documented profitable fixed per-video customer pricing for Veo 3.1: Lite 180/210/900 credits and Fast 360/390/1080 credits for 720p/1080p/4K.

### Changed

- Corrected Veo billing from the stale per-second presentation to the backend's model-and-resolution fixed request tiers; 4/6/8-second duration no longer multiplies the displayed charge.
- Updated reference-to-video guidance for current Fast/Lite support while retaining the 8-second validation rule and Wizzx task polling lifecycle.

## 2026-08-17

### Added

- Added English and Chinese guides for generating images and videos from Codex, Claude Code, and other shell-capable agents with one Wizzx API key.
- Documented strict `gpt-image-2` and `veo3` request schemas, safe parameter construction, asynchronous Task ID polling, terminal states, and duplicate-submission safeguards.
- Added machine-readable OpenAPI request schemas and endpoint pages for every public model, plus `/pricing` and credit balance endpoints.

### Changed

- Aligned the OpenAPI submit, status, success, and error schemas with the backend contract, including six client-visible task states and Wizzx API key authentication.
- Corrected current public endpoint parameter names, required fields, enum values, runtime limitations, and high-risk pricing examples for Veo, Seedance, Kling, Seedream, Nano Banana Pro, and ElevenLabs TTS.
- Added visible `llms.txt`, `llms-full.txt`, Markdown, and OpenAPI entrypoints to the bilingual agent guides, plus local and live checks that keep those references verifiable.

## 2026-08-11

### Fixed

- Fixed all 5 broken internal links reported by `mint broken-links`: the error-codes pages (en/zh) now point to the pricing page for the list of available models instead of the non-existent `api-reference/introduction`, and the leftover Mintlify template pages under `essentials/` now link to the official Mintlify docs (`image-embeds`, `api-playground/overview`) instead of dead relative paths.
- Localized the Pricing / Changelog / Introduction navigation anchors per language. The shared `navigation.global.anchors` in `docs.json` was split into language-specific `global` blocks: the English view keeps the original labels and links, while the Chinese view now shows 定价 / 更新日志 / 介绍 pointing to the existing translated pages under `zh/`.
