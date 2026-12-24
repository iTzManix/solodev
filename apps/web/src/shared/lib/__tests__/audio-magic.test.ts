import { describe, expect, test } from 'bun:test';
import { detectAudioMimeFromBytes, MAX_AUDIO_BYTES } from '@/shared/lib/audio-magic';

describe('shared/lib/audio-magic', () => {
  test('detects webm, ogg, mp4, wav and mp3 signatures', () => {
    expect(detectAudioMimeFromBytes(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01]))).toBe(
      'audio/webm',
    );
    expect(detectAudioMimeFromBytes(new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00]))).toBe(
      'audio/ogg',
    );
    expect(
      detectAudioMimeFromBytes(
        new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]),
      ),
    ).toBe('audio/mp4');
    expect(
      detectAudioMimeFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]),
      ),
    ).toBe('audio/wav');
    expect(detectAudioMimeFromBytes(new Uint8Array([0x49, 0x44, 0x33, 0x04]))).toBe('audio/mpeg');
    expect(detectAudioMimeFromBytes(new Uint8Array([0xff, 0xfb, 0x90, 0x64]))).toBe('audio/mpeg');
  });

  test('rejects unknown or tiny buffers', () => {
    expect(detectAudioMimeFromBytes(new Uint8Array([]))).toBeNull();
    expect(detectAudioMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(detectAudioMimeFromBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBeNull();
    expect(MAX_AUDIO_BYTES).toBe(4 * 1024 * 1024);
  });
});
