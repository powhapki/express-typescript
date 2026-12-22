# Decision register: Express 5 -> Fastify 5 (powhapki/express-typescript)

| ID | Question | Decision or assumption | Source | Status | Impact |
|---|---|---|---|---|---|
| D1 | What does "done" mean? | Identical HTTP behavior: status, JSON body, key headers | Customer | Confirmed | Parity harness is the gate |
| D2 | Can behavior change? | Only if called out and approved | Customer | Confirmed | Every diff goes to "Decisions needed" |
| D3 | Do old clients send odd URLs? | Yes. Keep case-insensitive paths and trailing slashes | Customer | Confirmed | Fastify routerOptions |
| D4 | Rate-limit headers, X-Request-Id? | Partners read rate-limit headers; support uses X-Request-Id | Customer | Confirmed | Header parity cases |
| D5 | Is /swagger.json part of the contract? | Yes. Docs UI is nice-to-have | Customer | Confirmed | M3 |
| D6 | Unknown paths return 200 HTML on every method. Keep? | Keep: the Swagger UI HTML at / and as the 200 text/html catch-all for every unmatched method and path, including POST /health-check and POST /users (2026-12-22) | Customer | Confirmed | M3b, blocks cutover |
| D7 | Invalid JSON 400 HTML, empty JSON 200 HTML. Keep? | Keep: invalid JSON returns Express's 400 text/html with the same header set (no X-Request-Id or rate-limit headers); empty JSON falls through to the D6 catch-all (2026-12-22) | Customer | Confirmed | M3b |
| D8 | X-RateLimit-Reset: epoch seconds vs seconds remaining | Epoch seconds, as Express (2026-12-22) | Customer | Confirmed | Partner-facing |
| D9 | Rate limiter trusts X-Forwarded-For (bypass risk) | Match Express now (Fastify trustProxy: true); fix the bypass in a separate change (2026-12-22) | Customer | Confirmed | Security, out of scope |
| D10 | Scope of this session | In: plan, harness, one verified slice, draft PR. Out: merge, Express removal, perf | Me | Stated | Time box |
| D11 | Pre-existing Biome error | Out of scope, separate PR | Me | Proposed | CI stays red on master |
| D12 | Where can code and data go? | Code can go to the cloud; no production data | Customer | Confirmed | Log replay runs inside the customer network |
| D13 | Can AI push to master? | No. PRs with a human reviewer only | Customer | Confirmed | Draft PRs, explicit approvals |
| D14 | ETag value format differs: Express `W/"<length hex>-<sha1 base64, 27 chars>"`, Fastify (@fastify/etag) `W/"<sha1 base64>="`. Same body, different tag, so a tag from one server never matches on the other (200 instead of 304 while both run). Match Express's format? | Match Express exactly: `W/"<length hex>-<sha1 base64, first 27 chars>"` as the etag package produces, so an If-None-Match from either server gets 304 on the other (2026-12-22) | Customer | Confirmed | Caching during canary; parity checks presence only |
| D15 | Express sends `X-Powered-By: Express` on CORS preflight (204) responses only, because cors answers before helmet removes it. Fastify sends none. Reproduce it? | Drop it: Fastify sends no X-Powered-By on preflights. Approved difference (2026-12-22) | Customer | Confirmed | Preflight headers; not in golden |
| D16 | Rate-limit store size: express-rate-limit's MemoryStore keeps every client for the window; @fastify/rate-limit's LocalStore is an LRU of 5000 clients, so with more than 5000 active clients per window the oldest counters reset early. Raise the cap or use another store? | Unbounded store like express-rate-limit's MemoryStore (every client kept for its window, reset per window), as a custom @fastify/rate-limit store (2026-12-22) | Customer | Confirmed | Rate limiting under load |
| D17 | X-Forwarded-For whitespace: Express's `forwarded` trims only spaces around each entry; Fastify's `@fastify/forwarded` also trims tabs. A leftmost entry padded with a tab (`"\t1.2.3.4"`) is a separate rate-limit client on Express but the same client as `1.2.3.4` on Fastify, and `request.ip` differs. Match Express (key from a re-parsed header instead of request.ip) or keep Fastify's trimming? | Keep Fastify's trimming (request.ip as the key). Approved difference (2026-12-22) | Customer | Confirmed | Rate-limit keys for tab-padded headers; logs |
