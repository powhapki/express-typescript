import type { IncomingHttpHeaders } from "node:http";

// Port of fresh@2.0.0, which Express 5 uses for req.fresh. Kept byte-for-byte in behavior so that
// conditional GET/HEAD requests get the same 304 or 200 as Express.
const CACHE_CONTROL_NO_CACHE_REGEXP = /(?:^|,)\s*?no-cache\s*?(?:,|$)/;

type ResponseValidators = { etag?: string; "last-modified"?: string };

export function fresh(reqHeaders: IncomingHttpHeaders, resHeaders: ResponseValidators): boolean {
	const modifiedSince = reqHeaders["if-modified-since"];
	const noneMatch = reqHeaders["if-none-match"];

	if (!modifiedSince && !noneMatch) return false;

	const cacheControl = reqHeaders["cache-control"];
	if (cacheControl && CACHE_CONTROL_NO_CACHE_REGEXP.test(cacheControl)) return false;

	if (noneMatch) {
		if (noneMatch === "*") return true;
		const etag = resHeaders.etag;
		if (!etag) return false;
		for (const match of parseTokenList(noneMatch)) {
			if (match === etag || match === `W/${etag}` || `W/${match}` === etag) return true;
		}
		return false;
	}

	if (modifiedSince) {
		const lastModified = resHeaders["last-modified"];
		const modifiedStale = !lastModified || !(parseHttpDate(lastModified) <= parseHttpDate(modifiedSince));
		if (modifiedStale) return false;
	}

	return true;
}

function parseHttpDate(date: string): number {
	const timestamp = date && Date.parse(date);
	return typeof timestamp === "number" ? timestamp : Number.NaN;
}

function parseTokenList(str: string): string[] {
	let end = 0;
	const list: string[] = [];
	let start = 0;

	for (let i = 0, len = str.length; i < len; i++) {
		switch (str.charCodeAt(i)) {
			case 0x20 /*   */:
				if (start === end) start = end = i + 1;
				break;
			case 0x2c /* , */:
				list.push(str.substring(start, end));
				start = end = i + 1;
				break;
			default:
				end = i + 1;
				break;
		}
	}

	list.push(str.substring(start, end));
	return list;
}
