import type { FastifyInstance } from "fastify";

import { buildServer } from "@/fastify-app/server";

// Node's hostless listen tries IPv6 and falls back to IPv4 when IPv6 is unavailable, as Express does.
export async function listenHostless(server: FastifyInstance, port: number) {
	try {
		await server.listen({ port, host: "::" });
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code !== "EAFNOSUPPORT" && code !== "EADDRNOTAVAIL") throw error;
		await server.listen({ port, host: "0.0.0.0" });
	}
}

export async function startFastifyServer(port: number, onReady?: (server: FastifyInstance) => void) {
	const server = await buildServer();
	let closing: Promise<void> | undefined;

	const onCloseSignal = () => {
		if (closing) return;
		const timeout = setTimeout(() => process.exit(1), 10000);
		timeout.unref();
		closing = (async () => {
			try {
				// Drain with Node first, as Express does, so Fastify cannot add Connection: close or a 503 to active requests.
				await new Promise<void>((resolve, reject) => {
					server.server.close((error) => {
						if (error && (error as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING") reject(error);
						else resolve();
					});
				});
				await server.close();
			} catch (error) {
				server.log.error(error);
				process.exitCode = 1;
			} finally {
				clearTimeout(timeout);
			}
		})();
	};

	process.on("SIGINT", onCloseSignal);
	process.on("SIGTERM", onCloseSignal);

	try {
		await listenHostless(server, port);
		onReady?.(server);
	} catch (error) {
		process.off("SIGINT", onCloseSignal);
		process.off("SIGTERM", onCloseSignal);
		server.log.error(error);
		await server.close();
		process.exitCode = 1;
	}

	return server;
}
