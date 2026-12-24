import {
  BilingualText,
  DatasetFolder,
  DatasetTopic,
  DatasetWord,
  WordListId,
} from './dataset.types';
import { ImageKind, imageUrl } from './images';
import { termKey } from './ngsl';
import { COMMON_TOPIC, GRAMMAR_TOPIC, TOPIC_RULES } from './topics';

export interface WordList {
  id: WordListId;
  columns: { term: string; rank: string };
  encoding: BufferEncoding;
  name: BilingualText;
  description: BilingualText;
  category: BilingualText;
}

const MIN_TOPIC_WORDS = 10;
const MAX_TOPIC_WORDS = 100;

const CORE_CATEGORY = { en: 'Core English', vi: 'Tiếng Anh cốt lõi' };
const WORK_CATEGORY = {
  en: 'Study & Work English',
  vi: 'Tiếng Anh học thuật & công việc',
};

// Listed from the most general to the most specialized.
export const WORD_LISTS: WordList[] = [
  {
    id: WordListId.NGSL,
    columns: { term: 'Lemma', rank: 'SFI Rank' },
    encoding: 'utf8',
    name: { en: 'General English', vi: 'Tiếng Anh tổng quát' },
    description: {
      en: 'The core words found in about 92% of everyday English texts.',
      vi: 'Những từ cốt lõi, có mặt trong khoảng 92% văn bản tiếng Anh thông dụng.',
    },
    category: CORE_CATEGORY,
  },
  {
    id: WordListId.SPOKEN,
    columns: { term: 'Lemma', rank: 'Rank' },
    encoding: 'utf8',
    name: { en: 'Spoken English', vi: 'Tiếng Anh đàm thoại' },
    description: {
      en: 'The words people use most in everyday conversation.',
      vi: 'Những từ được dùng nhiều nhất khi trò chuyện hằng ngày.',
    },
    category: CORE_CATEGORY,
  },
  {
    id: WordListId.FOUNDATION,
    columns: { term: 'Word', rank: 'Rank' },
    encoding: 'utf8',
    name: { en: 'Foundation English', vi: 'Tiếng Anh nền tảng' },
    description: {
      en: 'High-frequency starter words for beginners and young learners.',
      vi: 'Từ vựng cơ bản, tần suất cao, dành cho người mới bắt đầu.',
    },
    category: CORE_CATEGORY,
  },
  {
    id: WordListId.ACADEMIC,
    columns: { term: 'Word', rank: 'Rank' },
    encoding: 'utf8',
    name: { en: 'Academic English', vi: 'Tiếng Anh học thuật' },
    description: {
      en: 'Words that appear often in textbooks, lectures and research papers.',
      vi: 'Từ thường gặp trong giáo trình, bài giảng và bài nghiên cứu.',
    },
    category: WORK_CATEGORY,
  },
  {
    id: WordListId.BUSINESS,
    columns: { term: 'Word', rank: 'BSL Rank' },
    encoding: 'utf8',
    name: { en: 'Business English', vi: 'Tiếng Anh thương mại' },
    description: {
      en: 'Words for business, finance and management.',
      vi: 'Từ vựng về kinh doanh, tài chính và quản trị.',
    },
    category: WORK_CATEGORY,
  },
  {
    id: WordListId.WORKPLACE,
    columns: { term: 'Word', rank: 'TSL Rank' },
    encoding: 'latin1',
    name: { en: 'Workplace English', vi: 'Tiếng Anh công sở' },
    description: {
      en: 'Words for the office, travel, shopping and services.',
      vi: 'Từ vựng về văn phòng, đi lại, mua sắm và dịch vụ.',
    },
    category: WORK_CATEGORY,
  },
];

export function buildFolders(words: DatasetWord[]): DatasetFolder[] {
  return WORD_LISTS.map(({ id, name, description, category }) => ({
    id,
    name,
    description,
    category,
    imageUrl: imageUrl(ImageKind.FOLDER, id),
    topics: buildTopics(
      words
        .filter((word) => id in word.lists)
        .sort((a, b) => compareByRank(a, b, id)),
    ),
  }));
}

function compareByRank(a: DatasetWord, b: DatasetWord, id: WordListId): number {
  return (
    (a.lists[id] ?? Infinity) - (b.lists[id] ?? Infinity) ||
    (termKey(a.term) < termKey(b.term) ? -1 : 1)
  );
}

function buildTopics(words: DatasetWord[]): DatasetTopic[] {
  const terms = new Map<string, string[]>();
  for (const word of words) {
    terms.set(word.topicId, [...(terms.get(word.topicId) ?? []), word.term]);
  }
  const isTooSmall = (id: string) =>
    id !== COMMON_TOPIC.id && (terms.get(id)?.length ?? 0) < MIN_TOPIC_WORDS;
  const common = words
    .filter(
      (word) => word.topicId === COMMON_TOPIC.id || isTooSmall(word.topicId),
    )
    .map((word) => word.term);

  return [
    ...[...TOPIC_RULES, GRAMMAR_TOPIC]
      .filter((topic) => !isTooSmall(topic.id))
      .flatMap((topic) => splitTopic(topic, terms.get(topic.id) ?? [])),
    ...(common.length > 0 ? splitTopic(COMMON_TOPIC, common) : []),
  ];
}

function splitTopic(
  topic: { id: string; name: BilingualText },
  terms: string[],
): DatasetTopic[] {
  const parts = Math.ceil(terms.length / MAX_TOPIC_WORDS);
  const image = imageUrl(ImageKind.TOPIC, topic.id);
  if (parts <= 1) {
    return [{ id: topic.id, name: topic.name, imageUrl: image, terms }];
  }
  const size = Math.ceil(terms.length / parts);
  return Array.from({ length: parts }, (_, i) => ({
    // The first part keeps the id, so splitting a topic later moves no cards.
    id: i === 0 ? topic.id : `${topic.id}-${i + 1}`,
    name: {
      en: `${topic.name.en} ${i + 1}`,
      vi: `${topic.name.vi} ${i + 1}`,
    },
    imageUrl: image,
    terms: terms.slice(i * size, (i + 1) * size),
  }));
}
