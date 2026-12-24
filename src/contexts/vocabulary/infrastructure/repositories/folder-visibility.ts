/** SQL counterpart of Folder.isVisibleTo. Requires a :userId parameter. */
export const visibleFolderCondition = (alias: string): string =>
  `(${alias}.authorId = :userId OR ${alias}.category IS NOT NULL OR ${alias}.isSystem = true)`;
