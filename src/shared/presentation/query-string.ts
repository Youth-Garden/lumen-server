type QueryValue = string | string[];

/** Reads `name[]=value` as a list, the form in which the web apps send one. */
export function parseQueryString(text: string): Record<string, QueryValue> {
  const query = Object.create(null) as Record<string, QueryValue>;
  for (const [key, value] of new URLSearchParams(text)) {
    const name = key.endsWith('[]') ? key.slice(0, -2) : key;
    const current = query[name];
    if (current !== undefined) query[name] = [current, value].flat();
    else query[name] = name === key ? value : [value];
  }
  return query;
}
