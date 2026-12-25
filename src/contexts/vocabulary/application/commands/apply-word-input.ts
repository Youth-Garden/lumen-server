import {
  editWord,
  listRelatedTerms,
  type WordEdit,
  type WordInput,
} from '../../domain/edit-word';
import type { WordContent } from '../../domain/word-content';
import type { WordChanges } from '../ports/admin-word.repository';

export async function applyWordInput(
  changes: WordChanges,
  current: WordContent,
  input: WordInput,
): Promise<WordEdit> {
  const bank = await changes.findByTerms(listRelatedTerms(input));
  const edit = editWord(current, input, bank);
  await changes.requireMedia(edit.newImages, edit.newAudio);
  return edit;
}
