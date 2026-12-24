const ARPABET_VOWELS: Record<string, [stressed: string, unstressed: string]> = {
  AA: ['ɑː', 'ɑː'],
  AE: ['æ', 'æ'],
  AH: ['ʌ', 'ə'],
  AO: ['ɔː', 'ɔː'],
  AW: ['aʊ', 'aʊ'],
  AY: ['aɪ', 'aɪ'],
  EH: ['e', 'e'],
  ER: ['ɝː', 'ɚ'],
  EY: ['eɪ', 'eɪ'],
  IH: ['ɪ', 'ɪ'],
  IY: ['iː', 'i'],
  OW: ['oʊ', 'oʊ'],
  OY: ['ɔɪ', 'ɔɪ'],
  UH: ['ʊ', 'ʊ'],
  UW: ['uː', 'uː'],
};

const ARPABET_CONSONANTS: Record<string, string> = {
  B: 'b',
  CH: 'tʃ',
  D: 'd',
  DH: 'ð',
  F: 'f',
  G: 'ɡ',
  HH: 'h',
  JH: 'dʒ',
  K: 'k',
  L: 'l',
  M: 'm',
  N: 'n',
  NG: 'ŋ',
  P: 'p',
  R: 'r',
  S: 's',
  SH: 'ʃ',
  T: 't',
  TH: 'θ',
  V: 'v',
  W: 'w',
  Y: 'j',
  Z: 'z',
  ZH: 'ʒ',
};

const BRITFONE_SYMBOLS: Record<string, string> = {
  ɐ: 'ʌ',
  ɛ: 'e',
  ɛə: 'eə',
  g: 'ɡ',
  ɹ: 'r',
};

const LEGAL_CLUSTERS = new Set(
  (
    'pl pr bl br tr dr kl kr ɡl ɡr fl fr θr ʃr sl sm sn sp st sk sw tw dw kw ɡw θw ' +
    'spl spr str skr skw pj bj tj dj kj ɡj mj nj fj vj hj lj sj θj spj stj skj'
  ).split(' '),
);

interface Phone {
  symbol: string;
  vowel: boolean;
  stress: '' | 'ˈ' | 'ˌ';
}

export function arpabetToIpa(arpabet: string): string {
  return tidyStress(splitRColoredVowels(renderArpabet(arpabet)));
}

export function britfoneToIpa(transcription: string): string {
  return tidyStress(renderBritfone(transcription));
}

// Learner dictionaries write "around" as /əˈraʊnd/, not /ɚˈaʊnd/.
export function splitRColoredVowels(ipa: string): string {
  return ipa.replace(/ɚ([ˈˌ]?)(?=[aeiouæɑɒɔəɜɝɚɪʊʌ])/g, 'ə$1r');
}

// Last parts of compound words and their sound. Their stress mark must not take
// a consonant of the first part: "bedroom" is /ˈbedˌruːm/, not /ˈbeˌdruːm/.
const COMPOUND_ENDINGS: [spelling: string, sound: string][] = [
  ['weekend', 'end'],
  ['line', 'laɪn'],
  ['man', 'mæn'],
  ['mate', 'meɪt'],
  ['out', 'aʊt'],
  ['over', '(?:oʊvɚ|əʊvə)'],
  ['owner', '(?:oʊnɚ|əʊnə)'],
  ['port', 'pɔːr?t'],
  ['read', 'riːd'],
  ['room', 'ruːm'],
  ['time', 'taɪm'],
  ['walk', 'wɔːk'],
  ['watch', 'w[ɑɒ]ː?tʃ'],
  ['way', 'weɪ'],
  ['wear', '(?:wer|weə)'],
  ['where', '(?:wer|weə)'],
  ['while', 'waɪl'],
  ['wise', 'waɪz'],
  ['word', 'w[ɝɜ]ːd'],
  ['work', 'w[ɝɜ]ːk'],
];

const NOT_COMPOUND = new Set(['about', 'without', 'decline', 'incline']);

export function markCompound(term: string, ipa: string): string {
  const ending = COMPOUND_ENDINGS.find(([spelling]) => term.endsWith(spelling));
  if (!ending || NOT_COMPOUND.has(term)) return ipa;
  return ipa.replace(
    new RegExp(`([ˈˌ])([^aeiouæɑɒɔəɜɝɚɪʊʌˈˌ/]+)(${ending[1]}/)$`),
    '$2$1$3',
  );
}

// The dictionaries mark stresses that learner dictionaries leave out: on a
// short prefix right before another stress ("invite") and on a final "-ly" or
// "-ty". In "outweigh" and "lightweight" the "t" closes the first syllable.
function tidyStress(ipa: string): string {
  return ipa
    .replace(
      /ˌ([^aeiouæɑɒɔəɜɝɚɪʊʌˈˌ]*(?:ɪ|e(?![ɪər])|riː)[^aeiouæɑɒɔəɜɝɚɪʊʌˈˌ]*)(?=[ˈˌ])/g,
      '$1',
    )
    .replace(/ˌ([ltr])iː\/$/, '$1i/')
    .replace(/(aʊ|laɪ)([ˈˌ])t(?=[wr])/g, '$1t$2')
    .replace(/^\/əp(?=ˈ)/, '/ʌp');
}

function renderArpabet(arpabet: string): string {
  return render(
    arpabet
      .trim()
      .split(/\s+/)
      .map((token) => {
        const match = /^([A-Z]+)([012])?$/.exec(token);
        if (!match) throw new Error(`Unknown ARPABET token: ${token}`);
        const [, base, level] = match;
        if (level !== undefined && base in ARPABET_VOWELS) {
          return {
            symbol: ARPABET_VOWELS[base][level === '0' ? 1 : 0],
            vowel: true,
            stress: level === '1' ? 'ˈ' : level === '2' ? 'ˌ' : '',
          } satisfies Phone;
        }
        if (!(base in ARPABET_CONSONANTS)) {
          throw new Error(`Unknown ARPABET token: ${token}`);
        }
        return {
          symbol: ARPABET_CONSONANTS[base],
          vowel: false,
          stress: '',
        } satisfies Phone;
      }),
  );
}

function renderBritfone(transcription: string): string {
  return render(
    transcription
      .trim()
      .split(/\s+/)
      .map((token) => {
        const stress = /^[ˈˌ]/.exec(token)?.[0] as Phone['stress'] | undefined;
        const raw = stress ? token.slice(1) : token;
        return {
          symbol: BRITFONE_SYMBOLS[raw] ?? raw,
          vowel: /[aeiouæɑɒɔəɛɜɪʊʌɐ]/.test(raw),
          stress: stress ?? '',
        };
      }),
  );
}

// Moves each stress mark to the start of its syllable (maximal onset).
function render(phones: Phone[]): string {
  const syllables = phones.filter((phone) => phone.vowel).length;
  if (syllables === 0) throw new Error('Transcription has no vowel');
  const marks = new Map<number, string>();
  phones.forEach((phone, index) => {
    if (!phone.stress || syllables === 1) return;
    marks.set(onsetStart(phones, index), phone.stress);
  });
  return `/${phones.map((phone, i) => (marks.get(i) ?? '') + phone.symbol).join('')}/`;
}

function onsetStart(phones: Phone[], vowelIndex: number): number {
  let first = vowelIndex;
  while (first > 0 && !phones[first - 1].vowel) first--;
  if (first === 0) return 0;
  for (let start = first; start < vowelIndex - 1; start++) {
    const cluster = phones
      .slice(start, vowelIndex)
      .map((phone) => phone.symbol)
      .join('');
    if (LEGAL_CLUSTERS.has(cluster)) return start;
  }
  const single = vowelIndex - 1;
  return phones[single].vowel || phones[single].symbol === 'ŋ'
    ? vowelIndex
    : single;
}
