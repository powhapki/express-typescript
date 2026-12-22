# Baseline (Before any change)
- pnpm test: 6 fiels, 21 tests passed
- pnpm exec tsc --noEmit: pass
- pnpm exec biome check: 1 error pnpm (src/api/user/__tests__/userRouter.test.ts:21), so CI "Code Quality" is red on master)
- Server : starts on : 8080 with an ERR_ERL_KEY_GEN_IPV6 warning; logs "production" without .env
- HTTP Behavior: parity/golden.json
