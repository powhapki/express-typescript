import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";

import { asPluginStore, MemoryStore } from "@/fastify-app/rateLimitStore";

const windowMs = 15 * 60 * 1000;

describe("MemoryStore (D16)", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("keeps every client above 5000 keys", () => {
		const store = new MemoryStore(windowMs);
		for (let i = 0; i < 6000; i++) store.increment(`10.0.${Math.floor(i / 256)}.${i % 256}`);

		expect(store.size).toBe(6000);
		expect(store.increment("10.0.0.0").totalHits).toBe(2);
		expect(store.increment("10.0.23.111").totalHits).toBe(2);
		store.shutdown();
	});

	it("keeps the first of 6000 clients through @fastify/rate-limit", async () => {
		const store = new MemoryStore(windowMs);
		const app = Fastify({ trustProxy: true });
		await app.register(rateLimit, {
			max: 1,
			timeWindow: windowMs,
			store: asPluginStore(store),
			keyGenerator: (request) => request.ip,
		});
		app.get("/", async () => "ok");
		await app.ready();

		const first = await app.inject({ url: "/", headers: { "x-forwarded-for": "10.0.0.0" } });
		expect(first.statusCode).toBe(200);
		for (let i = 1; i < 6000; i++) {
			await app.inject({ url: "/", headers: { "x-forwarded-for": `10.0.${Math.floor(i / 256)}.${i % 256}` } });
		}
		const again = await app.inject({ url: "/", headers: { "x-forwarded-for": "10.0.0.0" } });

		expect(store.size).toBe(6000);
		expect(again.statusCode).toBe(429);
		await app.close();
		store.shutdown();
	});

	it("resets a client's count once its window ends, keeping an absolute resetTime", () => {
		vi.useFakeTimers({ now: 1_000_000 });
		const store = new MemoryStore(windowMs);

		const first = store.increment("a");
		expect(first).toEqual({ totalHits: 1, resetTime: 1_000_000 + windowMs });
		vi.advanceTimersByTime(windowMs - 1);
		expect(store.increment("a").totalHits).toBe(2);
		vi.advanceTimersByTime(1);
		expect(store.increment("a")).toEqual({ totalHits: 1, resetTime: 1_000_000 + 2 * windowMs });
		store.shutdown();
	});

	it("drops clients idle for a full window", () => {
		vi.useFakeTimers({ now: 0 });
		const store = new MemoryStore(windowMs);
		store.increment("idle");
		vi.advanceTimersByTime(windowMs);
		expect(store.get("idle")).toBeDefined();
		vi.advanceTimersByTime(windowMs);
		expect(store.get("idle")).toBeUndefined();
		store.shutdown();
	});
});
