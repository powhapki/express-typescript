import { env } from "@/common/utils/envConfig";

async function startExpress() {
	const { app, logger } = await import("@/server");

	const server = app.listen(env.PORT, (error?: Error) => {
		if (error) {
			process.off("SIGINT", onCloseSignal);
			process.off("SIGTERM", onCloseSignal);
			logger.error(error);
			process.exitCode = 1;
			return;
		}
		const { NODE_ENV, HOST, PORT } = env;
		logger.info(`Server (${NODE_ENV}) running on port http://${HOST}:${PORT}`);
	});

	const onCloseSignal = () => {
		logger.info("sigint received, shutting down");
		server.close(() => {
			logger.info("server closed");
			process.exit();
		});
		setTimeout(() => process.exit(1), 10000).unref(); // Force shutdown after 10s
	};

	process.on("SIGINT", onCloseSignal);
	process.on("SIGTERM", onCloseSignal);
}

async function main() {
	if (env.HTTP_SERVER === "fastify") {
		const { startFastifyServer } = await import("@/fastify-app/listen");
		await startFastifyServer(env.PORT, (server) => {
			const { NODE_ENV, HOST, PORT } = env;
			server.log.info(`Server (${NODE_ENV}, fastify) running on port http://${HOST}:${PORT}`);
		});
		return;
	}

	await startExpress();
}

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
