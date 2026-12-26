import type { OewnSynset } from './oewn';

export interface TopicRule {
  id: string;
  name: { en: string; vi: string };
  roots: string[];
  lexfiles: string[];
}

// First matching rule wins, so narrow topics come before broad ones.
// Roots are "lemma/lexfile" and match the synset itself or any hypernym.
export const TOPIC_RULES: TopicRule[] = [
  t(
    'family',
    'Family & Relationships',
    'Gia đình & Quan hệ',
    'relative/noun.person kin/noun.group family/noun.group spouse/noun.person friend/noun.person marriage/noun.state',
  ),
  t(
    'jobs',
    'Jobs & People at Work',
    'Nghề nghiệp & Người đi làm',
    'worker/noun.person professional/noun.person leader/noun.person employment/noun.act occupation/noun.act employee/noun.person official/noun.person skilled worker/noun.person',
  ),
  t(
    'people',
    'People & Roles',
    'Con người & Vai trò',
    'people/noun.group gathering/noun.group',
    'noun.person',
  ),
  t(
    'health',
    'Health & Medicine',
    'Sức khỏe & Y tế',
    'ill health/noun.state illness/noun.state medicine/noun.artifact drug/noun.artifact medical procedure/noun.act medical science/noun.cognition medical institution/noun.artifact injury/noun.state symptom/noun.cognition',
  ),
  t(
    'body',
    'Body & Physical Actions',
    'Cơ thể & Hoạt động cơ thể',
    '',
    'noun.body verb.body verb.perception',
  ),
  t(
    'food',
    'Food & Drink',
    'Đồ ăn & Thức uống',
    'eating place/noun.artifact cooking/noun.act meal/noun.food',
    'noun.food verb.consumption',
  ),
  t(
    'nature',
    'Nature, Animals & Plants',
    'Thiên nhiên, Động vật & Thực vật',
    'geological formation/noun.object body of water/noun.object',
    'noun.animal noun.plant noun.object',
  ),
  t(
    'weather',
    'Weather & Environment',
    'Thời tiết & Môi trường',
    'weather/noun.phenomenon atmospheric phenomenon/noun.phenomenon',
    'verb.weather',
  ),
  t(
    'time',
    'Time, Dates & Events',
    'Thời gian & Sự kiện',
    '',
    'noun.time noun.event',
  ),
  t(
    'numbers',
    'Numbers & Measurement',
    'Con số & Đo lường',
    'mathematics/noun.cognition magnitude/noun.attribute',
    'noun.quantity noun.shape',
  ),
  t(
    'education',
    'Education & Learning',
    'Giáo dục & Học tập',
    'education/noun.act educational institution/noun.group course/noun.act test/noun.communication school/noun.group scholarship/noun.cognition',
  ),
  t(
    'technology',
    'Technology & Devices',
    'Công nghệ & Thiết bị',
    'electronic equipment/noun.artifact software/noun.communication machine/noun.artifact electronic device/noun.artifact computer network/noun.artifact computer science/noun.cognition',
  ),
  t(
    'science',
    'Science & Research',
    'Khoa học & Nghiên cứu',
    'science/noun.cognition research/noun.act chemical element/noun.substance',
    'noun.substance noun.phenomenon noun.process',
  ),
  t(
    'law',
    'Law, Government & Society',
    'Pháp luật, Chính quyền & Xã hội',
    'law/noun.group law/noun.communication legal document/noun.communication government/noun.group crime/noun.act legal action/noun.act political orientation/noun.cognition force/noun.group armed service/noun.group political unit/noun.group',
  ),
  t(
    'money',
    'Money & Finance',
    'Tiền bạc & Tài chính',
    '',
    'noun.possession verb.possession',
  ),
  t(
    'business',
    'Business & Work',
    'Kinh doanh & Công việc',
    'business/noun.act commerce/noun.act commercial enterprise/noun.group transaction/noun.act work/noun.act',
  ),
  t(
    'travel',
    'Travel & Transport',
    'Du lịch & Giao thông',
    'conveyance/noun.artifact way/noun.artifact travel/noun.act',
  ),
  t(
    'clothes',
    'Clothes & Appearance',
    'Quần áo & Diện mạo',
    'clothing/noun.artifact footwear/noun.artifact jewelry/noun.artifact fabric/noun.artifact',
  ),
  t(
    'home',
    'Home & Everyday Objects',
    'Nhà cửa & Đồ dùng',
    'furniture/noun.artifact housing/noun.artifact room/noun.artifact container/noun.artifact home appliance/noun.artifact implement/noun.artifact furnishing/noun.artifact',
  ),
  t(
    'places',
    'Places & Locations',
    'Địa điểm & Vị trí',
    'structure/noun.artifact facility/noun.artifact',
    'noun.location',
  ),
  t(
    'arts',
    'Arts, Sport & Entertainment',
    'Nghệ thuật, Thể thao & Giải trí',
    'diversion/noun.act art/noun.artifact music/noun.communication show/noun.communication sport/noun.act musical instrument/noun.artifact',
    'verb.competition',
  ),
  t('objects', 'Things & Products', 'Đồ vật & Sản phẩm', '', 'noun.artifact'),
  t(
    'feelings',
    'Feelings & Attitudes',
    'Cảm xúc & Thái độ',
    '',
    'noun.feeling verb.emotion noun.motive',
  ),
  t(
    'communication',
    'Communication & Language',
    'Giao tiếp & Ngôn ngữ',
    '',
    'noun.communication verb.communication',
  ),
  t(
    'thinking',
    'Thinking & Ideas',
    'Suy nghĩ & Ý tưởng',
    '',
    'noun.cognition verb.cognition',
  ),
  t(
    'movement',
    'Movement & Handling',
    'Di chuyển & Thao tác',
    '',
    'verb.motion verb.contact',
  ),
  t(
    'change',
    'Change & Creation',
    'Thay đổi & Sáng tạo',
    '',
    'verb.change verb.creation',
  ),
  t(
    'social-actions',
    'Social Actions & Cooperation',
    'Hành động xã hội & Hợp tác',
    '',
    'verb.social',
  ),
  t('actions', 'Activities & Actions', 'Hoạt động & Hành động', '', 'noun.act'),
  t(
    'qualities',
    'Qualities & Abstract Ideas',
    'Tính chất & Khái niệm',
    '',
    'noun.attribute noun.state noun.relation noun.Tops',
  ),
  t(
    'states',
    'States & Relationships',
    'Trạng thái & Mối liên hệ',
    '',
    'verb.stative',
  ),
  t(
    'describing',
    'Describing People & Things',
    'Miêu tả người & Sự vật',
    '',
    'adj.all adj.pert adj.ppl',
  ),
  t(
    'adverbs',
    'How, When & How Much',
    'Cách thức, Thời điểm & Mức độ',
    '',
    'adv.all',
  ),
];

export const COMMON_TOPIC = {
  id: 'common',
  name: { en: 'Common Words', vi: 'Từ thông dụng' },
};

export const GRAMMAR_TOPIC = {
  id: 'grammar',
  name: { en: 'Grammar Words', vi: 'Từ ngữ pháp' },
};

export function isTopicId(id: string): boolean {
  return [...TOPIC_RULES, COMMON_TOPIC, GRAMMAR_TOPIC].some(
    (topic) => topic.id === id,
  );
}

const GRAMMAR_POS = new Set([
  'pronoun',
  'preposition',
  'conjunction',
  'determiner',
  'auxiliary',
]);

export function resolveTopicId(
  partOfSpeech: string,
  synsetId: string | null,
  synsets: Map<string, OewnSynset>,
): string {
  if (GRAMMAR_POS.has(partOfSpeech)) return GRAMMAR_TOPIC.id;
  const own = synsetId ? synsets.get(synsetId) : undefined;
  if (!synsetId || !own) return COMMON_TOPIC.id;
  const ancestry = collectAncestry(synsetId, synsets);
  return (
    TOPIC_RULES.find(
      (rule) =>
        rule.lexfiles.includes(own.lexfile) ||
        rule.roots.some((root) => ancestry.has(root)),
    )?.id ?? COMMON_TOPIC.id
  );
}

function collectAncestry(
  synsetId: string,
  synsets: Map<string, OewnSynset>,
): Set<string> {
  const visited = new Set<string>();
  const names = new Set<string>();
  const queue = [synsetId];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const synset = synsets.get(id);
    if (!synset || visited.has(id)) continue;
    visited.add(id);
    synset.members.forEach((member) =>
      names.add(`${member}/${synset.lexfile}`),
    );
    queue.push(...synset.hypernyms);
  }
  return names;
}

function t(
  id: string,
  en: string,
  vi: string,
  roots: string,
  lexfiles = '',
): TopicRule {
  return {
    id,
    name: { en, vi },
    roots: roots === '' ? [] : (roots.match(/\S.*?\/\S+/g) ?? []),
    lexfiles: lexfiles === '' ? [] : lexfiles.split(' '),
  };
}
