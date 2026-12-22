#!/usr/bin/env node
// Black-box HTTP parity harness.
//   node scripts/parity.mjs record  [--base URL] [--cases FILE] [--golden FILE] [--volatile a,b] [--force]
//   node scripts/parity.mjs compare [--base URL] [--cases FILE] [--golden FILE] [--volatile a,b]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const TRACKED_HEADERS = [
	"x-request-id",
	"x-ratelimit-limit",
	"x-ratelimit-remaining",
	"x-ratelimit-reset",
	"ratelimit-policy",
	"ratelimit-limit",
	"ratelimit-remaining",
	"ratelimit-reset",
	"access-control-allow-credentials",
	"content-security-policy",
	"x-content-type-options",
	"strict-transport-security",
	"location",
	"etag",
	"retry-after",
];
const DEFAULT_VOLATILE = ["createdAt", "updatedAt"];
const VOLATILE_MARKER = "<volatile>";
const USAGE =
	"usage: node scripts/parity.mjs <record|compare> [--base URL] [--cases FILE] [--golden FILE] [--volatile a,b] [--force]";

function fail(message, code = 2) {
	console.error(message);
	process.exit(code);
}

function parseArgs(argv) {
	const [mode, ...rest] = argv;
	if (mode !== "record" && mode !== "compare") fail(USAGE);
	const opts = {
		mode,
		base: `http://localhost:${process.env.PORT || 8080}`,
		cases: "parity/cases.json",
		golden: "parity/golden.json",
		volatile: DEFAULT_VOLATILE,
		force: false,
	};
	for (let i = 0; i < rest.length; i++) {
		const flag = rest[i];
		if (flag === "--force") {
			opts.force = true;
			continue;
		}
		const value = rest[i + 1];
		if (value === undefined || value.startsWith("--")) fail(`missing value for ${flag}\n${USAGE}`);
		i++;
		if (flag === "--base") opts.base = value.replace(/\/+$/, "");
		else if (flag === "--cases") opts.cases = value;
		else if (flag === "--golden") opts.golden = value;
		else if (flag === "--volatile")
			opts.volatile = value
				.split(",")
				.map((k) => k.trim())
				.filter(Boolean);
		else fail(`unknown flag ${flag}\n${USAGE}`);
	}
	return opts;
}

function readJson(path, label) {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch (err) {
		fail(`cannot read ${label} ${path}: ${err.message}`);
	}
}

function maskVolatile(value, keys) {
	if (Array.isArray(value)) return value.map((v) => maskVolatile(v, keys));
	if (value && typeof value === "object") {
		const out = {};
		for (const [k, v] of Object.entries(value)) out[k] = keys.has(k) ? VOLATILE_MARKER : maskVolatile(v, keys);
		return out;
	}
	return value;
}

function summarizeBody(text, volatileKeys) {
	if (text.length === 0) return "<empty>";
	try {
		return maskVolatile(JSON.parse(text), volatileKeys);
	} catch {
		return "<non-json>";
	}
}

function headerValue(headers, name) {
	if (!headers) return undefined;
	const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
	return key === undefined ? undefined : headers[key];
}

function rateLimitResetKind(raw) {
	if (raw === null) return null;
	const value = Number(raw);
	if (!Number.isFinite(value)) return "invalid";
	return value > 1e9 ? "epoch" : "delta";
}

function requestOf(testCase) {
	return {
		method: testCase.method,
		path: testCase.path,
		headers: testCase.headers ?? null,
		body: testCase.body ?? null,
	};
}

async function runCase(base, testCase, volatileKeys) {
	const res = await fetch(base + testCase.path, {
		method: testCase.method,
		headers: testCase.headers,
		body: testCase.body,
		redirect: "manual",
	});
	const text = await res.text();
	const rawType = res.headers.get("content-type");
	const headers = {};
	for (const name of TRACKED_HEADERS) headers[name] = res.headers.has(name);
	const result = {
		name: testCase.name,
		request: requestOf(testCase),
		status: res.status,
		contentType: rawType ? rawType.split(";")[0].trim().toLowerCase() : null,
		headers,
		rateLimitResetKind: rateLimitResetKind(res.headers.get("x-ratelimit-reset")),
	};
	const sentRequestId = headerValue(testCase.headers, "x-request-id");
	if (sentRequestId !== undefined) result.requestIdEcho = res.headers.get("x-request-id") === sentRequestId;
	result.body = summarizeBody(text, volatileKeys);
	return result;
}

function diff(want, got, path, out) {
	if (Object.is(want, got)) return out;
	const bothObjects = want && got && typeof want === "object" && typeof got === "object";
	if (!bothObjects || Array.isArray(want) !== Array.isArray(got)) {
		out.push({ path, want, got });
		return out;
	}
	const keys = new Set([...Object.keys(want), ...Object.keys(got)]);
	for (const key of keys) {
		const childPath = Array.isArray(want) ? `${path}[${key}]` : `${path}.${key}`;
		if (!(key in want)) out.push({ path: childPath, want: "<absent>", got: got[key] });
		else if (!(key in got)) out.push({ path: childPath, want: want[key], got: "<absent>" });
		else diff(want[key], got[key], childPath, out);
	}
	return out;
}

const show = (v) => (typeof v === "string" ? v : JSON.stringify(v));

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	const cases = readJson(opts.cases, "cases");
	if (!Array.isArray(cases)) fail(`${opts.cases} must be a JSON array`);
	const volatileKeys = new Set(opts.volatile);

	if (opts.mode === "record" && existsSync(opts.golden) && !opts.force) {
		fail(`${opts.golden} already exists; pass --force to overwrite it`);
	}

	const results = [];
	for (const testCase of cases) {
		try {
			results.push(await runCase(opts.base, testCase, volatileKeys));
		} catch (err) {
			fail(
				`request failed for "${testCase.name}" (${testCase.method} ${opts.base}${testCase.path}): ${err.cause?.message || err.message}`,
			);
		}
	}

	if (opts.mode === "record") {
		mkdirSync(dirname(opts.golden), { recursive: true });
		writeFileSync(opts.golden, `${JSON.stringify(results, null, "\t")}\n`);
		console.log(`recorded ${results.length} cases from ${opts.base} to ${opts.golden}`);
		return;
	}

	const golden = new Map(readJson(opts.golden, "golden").map((entry) => [entry.name, entry]));
	let differing = 0;
	for (const got of results) {
		const want = golden.get(got.name);
		const diffs = want
			? diff(want, got, "", [])
			: [{ path: "", want: "<case missing from golden>", got: "<recorded now>" }];
		if (diffs.length === 0) continue;
		differing++;
		console.log(`DIFF ${got.name}`);
		if (diffs.some((d) => d.path === ".request" || d.path.startsWith(".request."))) {
			console.log("  request changed: the case definition differs from the one recorded in golden");
		}
		for (const d of diffs) {
			console.log(`  ${d.path.replace(/^\./, "") || "(case)"}`);
			console.log(`    want: ${show(d.want)}`);
			console.log(`    got:  ${show(d.got)}`);
		}
	}
	console.log(`${results.length} cases, ${results.length - differing} identical, ${differing} differ (${opts.base})`);
	if (differing > 0) process.exit(1);
}

main().catch((err) => fail(err.stack || String(err)));
