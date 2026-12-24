export enum ImageKind {
  FOLDER = 'folders',
  TOPIC = 'topics',
  WORD = 'words',
}

// Files are in "public/images/vocabulary" of the web app.
export function imageUrl(kind: ImageKind, slug: string): string {
  return `/images/vocabulary/${kind}/${slug}.webp`;
}
