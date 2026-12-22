import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor } from "@fastify/rate-limit";

export type RateLimitClient = { totalHits: number; resetTime: number };

// Port of express-rate-limit 8.3.1 MemoryStore (D16): every client is kept for its whole window, with no size cap.
// Clients not seen for a full window are dropped in bulk by rotating the two maps.
export class MemoryStore {
	private previous = new Map<string, RateLimitClient>();
	private current = new Map<string, RateLimitClient>();
	private readonly interval: NodeJS.Timeout;

	constructor(private readonly windowMs: number) {
		this.interval = setInterval(() => this.clearExpired(), windowMs);
		this.interval.unref();
	}

	get(key: string): RateLimitClient | undefined {
		return this.current.get(key) ?? this.previous.get(key);
	}

	increment(key: string, now = Date.now()): RateLimitClient {
		const client = this.getClient(key, now);
		if (client.resetTime <= now) this.resetClient(client, now);
		client.totalHits++;
		return client;
	}

	get size(): number {
		return this.current.size + this.previous.size;
	}

	clearExpired() {
		this.previous = this.current;
		this.current = new Map();
	}

	shutdown() {
		clearInterval(this.interval);
		this.current.clear();
		this.previous.clear();
	}

	private resetClient(client: RateLimitClient, now: number) {
		client.totalHits = 0;
		client.resetTime = now + this.windowMs;
	}

	private getClient(key: string, now: number): RateLimitClient {
		const existing = this.current.get(key);
		if (existing) return existing;
		let client = this.previous.get(key);
		if (client) {
			this.previous.delete(key);
		} else {
			client = { totalHits: 0, resetTime: 0 };
			this.resetClient(client, now);
		}
		this.current.set(key, client);
		return client;
	}
}

// @fastify/rate-limit builds its store with `new Store(options)`; returning an object from the constructor
// hands it this shared instance, so the hook can read the same client's absolute resetTime.
export function asPluginStore(store: MemoryStore): FastifyRateLimitStoreCtor {
	const adapter: FastifyRateLimitStore = {
		incr(key, callback) {
			const now = Date.now();
			const client = store.increment(key, now);
			callback(null, { current: client.totalHits, ttl: client.resetTime - now });
		},
		child() {
			return adapter;
		},
	};
	return function PluginStore() {
		return adapter;
	} as unknown as FastifyRateLimitStoreCtor;
}
