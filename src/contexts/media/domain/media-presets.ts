import { Permission } from '../../../shared/constants/enums';
import { MediaKind, MediaPreset } from './enums/media.enum';

const KB = 1024;
const MB = 1024 * KB;

export interface ImageRule {
  width: number;
  height: number;
  /** `inside` keeps the whole picture, `cover` crops it to the centre. */
  fit: 'inside' | 'cover';
  maxStoredBytes: number;
}

export interface PresetRule {
  kind: MediaKind;
  maxUploadBytes: number;
  /** Null for files that are stored unchanged. */
  image: ImageRule | null;
  /** Any one of these is needed besides `media.upload`. */
  permissions: Permission[];
}

const CONTENT_EDITORS = [
  Permission.VOCABULARY_UPDATE,
  Permission.FOLDER_UPDATE,
];

const SQUARE: PresetRule = {
  kind: MediaKind.IMAGE,
  maxUploadBytes: 5 * MB,
  image: { width: 512, height: 512, fit: 'inside', maxStoredBytes: 60 * KB },
  permissions: CONTENT_EDITORS,
};
const WIDE: PresetRule = {
  kind: MediaKind.IMAGE,
  maxUploadBytes: 5 * MB,
  image: { width: 1200, height: 675, fit: 'cover', maxStoredBytes: 120 * KB },
  permissions: CONTENT_EDITORS,
};

export const PRESET_RULES: Record<MediaPreset, PresetRule> = {
  [MediaPreset.WORD_IMAGE]: SQUARE,
  [MediaPreset.TOPIC_IMAGE]: SQUARE,
  [MediaPreset.FOLDER_COVER]: WIDE,
  [MediaPreset.BANNER_IMAGE]: { ...WIDE, permissions: [] },
  [MediaPreset.WORD_AUDIO]: {
    kind: MediaKind.AUDIO,
    maxUploadBytes: MB,
    image: null,
    permissions: CONTENT_EDITORS,
  },
};

export const MAX_UPLOAD_BYTES = Math.max(
  ...Object.values(PRESET_RULES).map(({ maxUploadBytes }) => maxUploadBytes),
);

export function mayUpload(
  preset: MediaPreset,
  permissions: Permission[],
): boolean {
  const { permissions: accepted } = PRESET_RULES[preset];
  return (
    accepted.length === 0 ||
    accepted.some((permission) => permissions.includes(permission))
  );
}
