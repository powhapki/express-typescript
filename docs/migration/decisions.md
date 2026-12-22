# Decision register: Express 5 -> Fastify 5 (powhapki/express-typescript)

| ID | Question | Decision or assumption | Source | Status | Impact |
|---|---|---|---|---|---|
| D1 | What does "done" mean? | Identical HTTP behavior: status, JSON body, key headers | Customer | Confirmed | Parity harness is the gate |
| D2 | Can behavior change? | Only if called out and approved | Customer | Confirmed | Every diff goes to "Decisions needed" |
| D3 | Do old clients send odd URLs? | Yes. Keep case-insensitive paths and trailing slashes | Customer | Confirmed | Fastify routerOptions |
| D4 | Rate-limit headers, X-Request-Id? | Partners read rate-limit headers; support uses X-Request-Id | Customer | Confirmed | Header parity cases |
| D5 | Is /swagger.json part of the contract? | Yes. Docs UI is nice-to-have | Customer | Confirmed | M3 |
| D6 | Unknown paths return 200 HTML on every method. Keep? | (open) | Found in golden | Open | M3, blocks cutover |
| D7 | Invalid JSON 400 HTML, empty JSON 200 HTML. Keep? | (open) | Found in golden | Open | M3 |
| D8 | X-RateLimit-Reset: epoch seconds vs seconds remaining | (open) | Found in pilot review | Open | Partner-facing |
| D9 | Rate limiter trusts X-Forwarded-For (bypass risk) | Match Express now; fix in a separate change | Me, to confirm | Proposed | Security, out of scope |
| D10 | Scope of this session | In: plan, harness, one verified slice, draft PR. Out: merge, Express removal, perf | Me | Stated | Time box |
| D11 | Pre-existing Biome error | Out of scope, separate PR | Me | Proposed | CI stays red on master |
| D12 | Where can code and data go? | Code can go to the cloud; no production data | Customer | Confirmed | Log replay runs inside the customer network |
| D13 | Can AI push to master? | No. PRs with a human reviewer only | Customer | Confirmed | Draft PRs, explicit approvals |
