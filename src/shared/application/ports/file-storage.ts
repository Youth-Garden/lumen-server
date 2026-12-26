export interface IFileStorage {
  /** Returns the public address of the stored file. */
  uploadFile(
    content: Buffer,
    key: string,
    contentType: string,
  ): Promise<string>;
  /** Succeeds when there is no such file. */
  deleteFile(key: string): Promise<void>;
}

export const FILE_STORAGE = Symbol('FILE_STORAGE');
