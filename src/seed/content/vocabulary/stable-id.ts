import { createHash } from 'node:crypto';

// Folders and topics keep these ids for good: links and admin edits use them.
export function folderSeedId(folder: string): string {
  return stableId(`folder:${folder}`);
}

export function topicSeedId(folder: string, topic: string): string {
  return stableId(`topic:${folder}:${topic}`);
}

// A UUID of version 5, made from the name instead of at random.
function stableId(name: string): string {
  const bytes = createHash('sha1').update(`lumen-seed:${name}`).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes
    .toString('hex')
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
