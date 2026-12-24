import { isAcceptedImage, isMp3 } from '../file-content';

const frame = (header: number[], length: number) => {
  const content = Buffer.alloc(length);
  content.set(header);
  return content;
};
// 128 kbps at 44.1 kHz, without and with padding.
const FRAME = frame([0xff, 0xfb, 0x90, 0x00], 417);
const PADDED_FRAME = frame([0xff, 0xfb, 0x92, 0x00], 418);
// 64 kbps at 24 kHz (MPEG-2), as speech generators write it.
const SPEECH_FRAME = frame([0xff, 0xf3, 0x84, 0xc4], 192);
const ID3 = Buffer.concat([
  Buffer.from('ID3'),
  Buffer.from([4, 0, 0, 0, 0, 1, 2]),
  Buffer.alloc(130),
]);

describe('isMp3', () => {
  it.each([
    ['frames', [FRAME, PADDED_FRAME, FRAME], true],
    ['speech frames', [SPEECH_FRAME, SPEECH_FRAME, SPEECH_FRAME], true],
    ['a tag and frames', [ID3, FRAME, FRAME, FRAME], true],
    ['only two frames', [FRAME, FRAME], false],
    ['a cut third frame', [FRAME, FRAME, FRAME.subarray(0, 100)], false],
    ['a tag alone', [ID3], false],
    ['a tag and text', [ID3, Buffer.from('<script>'.repeat(200))], false],
    ['text', [Buffer.from('<script>alert(1)</script>')], false],
    ['one frame and text', [FRAME, Buffer.alloc(2000, 'a')], false],
    ['nothing', [], false],
  ])('should tell whether %s is MP3', (_label, parts, expected) => {
    expect(isMp3(Buffer.concat(parts))).toBe(expected);
  });
});

describe('isAcceptedImage', () => {
  it.each([
    ['<svg xmlns="http://www.w3.org/2000/svg"/>', false],
    ['GIF89a', false],
    ['RIFF1234WAVE', false],
    ['RIFF1234WEBP', true],
    ['', false],
  ])('should tell whether %p is accepted', (content, expected) => {
    expect(isAcceptedImage(Buffer.from(content))).toBe(expected);
  });
});
