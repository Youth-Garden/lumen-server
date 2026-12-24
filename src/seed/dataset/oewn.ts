export interface OewnSense {
  id: string;
  synsetId: string;
  partOfSpeech: string;
  antonyms: string[];
}

export interface OewnSynset {
  definition: string;
  lexfile: string;
  members: string[];
  hypernyms: string[];
  examples: string[];
}

export interface Oewn {
  senses: Map<string, OewnSense[]>;
  synsets: Map<string, OewnSynset>;
}

const POS: Record<string, string> = {
  n: 'noun',
  v: 'verb',
  a: 'adjective',
  s: 'adjective',
  r: 'adverb',
};

export function parseOewn(xml: string): Oewn {
  const senses = new Map<string, OewnSense[]>();
  const synsets = new Map<string, OewnSynset>();
  const lemmaByEntry = new Map<string, string>();
  const lemmaBySense = new Map<string, string>();
  const antonymTargets = new Map<string, string[]>();

  for (const [, entryId, body] of xml.matchAll(
    /<LexicalEntry id="([^"]+)">([\s\S]*?)<\/LexicalEntry>/g,
  )) {
    const lemma = /<Lemma writtenForm="([^"]+)" partOfSpeech="(\w)"/.exec(body);
    if (!lemma) throw new Error(`Entry ${entryId} has no lemma`);
    const form = decode(lemma[1]);
    lemmaByEntry.set(entryId, form);
    const key = form.toLowerCase();
    const list = senses.get(key) ?? [];
    for (const [, id, synsetId, selfClosing, relations] of body.matchAll(
      /<Sense id="([^"]+)"[^>]*? synset="([^"]+)"[^>]*?(?:(\/)>|>([\s\S]*?)<\/Sense>)/g,
    )) {
      lemmaBySense.set(id, form);
      list.push({ id, synsetId, partOfSpeech: POS[lemma[2]], antonyms: [] });
      if (!selfClosing) {
        antonymTargets.set(
          id,
          [...relations.matchAll(/relType="antonym" target="([^"]+)"/g)].map(
            (match) => match[1],
          ),
        );
      }
    }
    senses.set(key, list);
  }

  for (const [, id, attributes, body] of xml.matchAll(
    /<Synset id="([^"]+)"([^>]*)>([\s\S]*?)<\/Synset>/g,
  )) {
    synsets.set(id, {
      definition: decode(
        /<Definition>([\s\S]*?)<\/Definition>/.exec(body)?.[1] ?? '',
      ),
      lexfile: /lexfile="([^"]+)"/.exec(attributes)?.[1] ?? '',
      members: (/members="([^"]+)"/.exec(attributes)?.[1] ?? '')
        .split(' ')
        .flatMap((entryId) => lemmaByEntry.get(entryId) ?? []),
      hypernyms: [
        ...body.matchAll(/relType="(?:instance_)?hypernym" target="([^"]+)"/g),
      ].map((match) => match[1]),
      examples: [...body.matchAll(/<Example[^>]*>([\s\S]*?)<\/Example>/g)].map(
        (match) => decode(match[1]),
      ),
    });
  }

  for (const list of senses.values()) {
    for (const sense of list) {
      sense.antonyms = (antonymTargets.get(sense.id) ?? []).flatMap(
        (target) => lemmaBySense.get(target) ?? [],
      );
    }
  }
  return { senses, synsets };
}

function decode(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
