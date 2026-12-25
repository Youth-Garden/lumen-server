import { createHash } from 'node:crypto';
import type { DatasetWord } from '../dataset/dataset.types';
import type { Accent } from '../dataset/pronunciation';
import { toKokoroPhonemes } from './kokoro-phonemes';

export interface AudioItem {
  file: string;
  accent: Accent;
  ipa: string;
  phonemes: string;
  terms: string[];
}

// The name comes from the IPA, so words that sound the same share a file.
export function audioFile(ipa: string, accent: Accent): string {
  const hash = createHash('sha256').update(ipa.normalize('NFC')).digest('hex');
  return `${accent}/${hash.slice(0, 16)}.mp3`;
}

export function listAudio(words: DatasetWord[]): AudioItem[] {
  const items = new Map<string, AudioItem>();
  const add = (term: string, accent: Accent, ipa: string | null) => {
    if (!ipa) return;
    const file = audioFile(ipa, accent);
    const known = items.get(file);
    if (!known) {
      const phonemes = toKokoroPhonemes(ipa, accent);
      items.set(file, { file, accent, ipa, phonemes, terms: [term] });
    } else if (!known.terms.includes(term)) {
      known.terms.push(term);
    }
  };
  for (const word of words) {
    const spoken = [word, ...word.senses.map((sense) => sense.pronunciation)];
    for (const pronunciation of spoken) {
      if (!pronunciation) continue;
      add(word.term, 'us', pronunciation.phoneticUs);
      add(word.term, 'uk', pronunciation.phoneticUk);
    }
  }
  return [...items.values()];
}
