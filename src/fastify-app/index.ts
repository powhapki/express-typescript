import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { buildServer } from "@/fastify-app/server";

// Node's hostless listen tries IPv6 and falls back to IPv4 when IPv6 is unavailable, as Express does.
async function listen(server: FastifyInstance, port: number) {
	try {
		await server.listen({ port, host: "::" });
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code !== "EAFNOSUPPORT" && code !== "EADDRNOTAVAIL") throw error;
		await server.listen({ port, host: "0.0.0.0" });
	}
}

async function main() {
	const port = z.coerce.number().int().min(1).max(65535).default(8081).parse(process.env.PORT_FASTIFY);
	const server = await buildServer();

	const onCloseSignal = async () => {
		const timeout = setTimeout(() => process.exit(1), 10000);
		timeout.unref();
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
	};

	process.once("SIGINT", onCloseSignal);
	process.once("SIGTERM", onCloseSignal);

	try {
		await listen(server, port);
	} catch (error) {
		server.log.error(error);
		await server.close();
		process.exitCode = 1;
	}
}

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
