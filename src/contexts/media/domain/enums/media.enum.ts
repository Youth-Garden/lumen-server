export { MediaKind } from '../../../../shared/application/ports/media-library';

export enum MediaPreset {
  WORD_IMAGE = 'WORD_IMAGE',
  TOPIC_IMAGE = 'TOPIC_IMAGE',
  FOLDER_COVER = 'FOLDER_COVER',
  BANNER_IMAGE = 'BANNER_IMAGE',
  WORD_AUDIO = 'WORD_AUDIO',
}

export enum MediaUsageType {
  WORD = 'WORD',
  FOLDER = 'FOLDER',
  TOPIC = 'TOPIC',
  BANNER = 'BANNER',
}
