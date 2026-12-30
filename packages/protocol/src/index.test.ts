import { describe, expect, it } from 'vitest';
import { ClientMessageSchema, RoomCodeSchema } from './index.js';

describe('RoomCodeSchema', () => {
  it('accepts 4 letters from the vowel-free alphabet', () => {
    expect(RoomCodeSchema.safeParse('BCDF').success).toBe(true);
  });

  it('rejects codes with vowels or the wrong length', () => {
    expect(RoomCodeSchema.safeParse('CAFE').success).toBe(false);
    expect(RoomCodeSchema.safeParse('BCD').success).toBe(false);
    expect(RoomCodeSchema.safeParse('BCDFG').success).toBe(false);
  });
});

describe('ClientMessageSchema', () => {
  it('parses a valid hello', () => {
    const result = ClientMessageSchema.safeParse({
      type: 'hello',
      roomCode: 'BCDF',
      protocolVersion: 1,
      name: 'Alice',
    });
    expect(result.success).toBe(true);
  });

  it('parses a valid chat message', () => {
    const result = ClientMessageSchema.safeParse({ type: 'chat', text: 'hello' });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown message type', () => {
    const result = ClientMessageSchema.safeParse({ type: 'nonsense' });
    expect(result.success).toBe(false);
  });

  it('rejects a chat message over 200 characters', () => {
    const result = ClientMessageSchema.safeParse({ type: 'chat', text: 'a'.repeat(201) });
    expect(result.success).toBe(false);
  });
});
