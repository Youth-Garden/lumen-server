export function parseTsv(text: string): Record<string, string>[] {
  const [header, ...lines] = text
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line !== '');
  const names = header.split('\t');
  return lines.map((line) => {
    const cells = line.split('\t');
    if (cells.length !== names.length) {
      throw new Error(`Expected ${names.length} columns: ${line}`);
    }
    return Object.fromEntries(names.map((name, i) => [name, cells[i]]));
  });
}
