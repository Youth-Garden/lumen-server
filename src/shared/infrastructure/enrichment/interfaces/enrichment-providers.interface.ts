export interface IImageProvider {
  readonly name: string;
  isEnabled(): boolean;
  fetchImage(term: string): Promise<string | null>;
}
