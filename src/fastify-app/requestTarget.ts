// Express extracts absolute-form pathnames but matches them literally, without decoding or normalization.
export function rawPathname(target: string): string {
	const targetWithoutQuery = target.split("?", 1)[0] ?? "";
	const scheme = /^[a-z][a-z\d+.-]*:\/\//i.exec(targetWithoutQuery);
	if (!scheme) return targetWithoutQuery;
	const pathStart = targetWithoutQuery.indexOf("/", scheme[0].length);
	return pathStart === -1 ? "/" : targetWithoutQuery.slice(pathStart);
}
