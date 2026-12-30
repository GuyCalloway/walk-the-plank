import { env, evictDurableObject, SELF } from 'cloudflare:test';
import type { ClientMessage, ServerMessage } from '@walk-the-plank/protocol';
import { describe, expect, it } from 'vitest';

function send(ws: WebSocket, message: ClientMessage): void {
  ws.send(JSON.stringify(message));
}

function nextMessage(ws: WebSocket, timeoutMs = 2000): Promise<ServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for a message')), timeoutMs);
    ws.addEventListener(
      'message',
      (event) => {
        clearTimeout(timer);
        resolve(JSON.parse(event.data as string) as ServerMessage);
      },
      { once: true },
    );
  });
}

async function createRoom(): Promise<string> {
  const response = await SELF.fetch('https://example.com/api/rooms', { method: 'POST' });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { roomCode: string };
  return body.roomCode;
}

async function connect(code: string): Promise<WebSocket> {
  const response = await SELF.fetch(`https://example.com/api/rooms/${code}/ws`, {
    headers: { Upgrade: 'websocket' },
  });
  const ws = response.webSocket;
  if (!ws) throw new Error('Expected a WebSocket upgrade.');
  ws.accept();
  return ws;
}

describe('RoomDO', () => {
  it('POST /api/rooms allocates a 4-letter vowel-free code', async () => {
    const code = await createRoom();
    expect(code).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
  });

  it('lets three clients join, chat, and see presence changes', async () => {
    const code = await createRoom();

    const alice = await connect(code);
    send(alice, { type: 'hello', roomCode: code, protocolVersion: 1, name: 'Alice' });
    const aliceWelcome = await nextMessage(alice);
    expect(aliceWelcome.type).toBe('welcome');

    const bob = await connect(code);
    send(bob, { type: 'hello', roomCode: code, protocolVersion: 1, name: 'Bob' });
    const bobWelcome = await nextMessage(bob);
    expect(bobWelcome.type).toBe('welcome');
    const aliceSeesbob = await nextMessage(alice);
    expect(aliceSeesbob).toMatchObject({ type: 'room' });
    if (aliceSeesbob.type === 'room') expect(aliceSeesbob.snapshot.players).toHaveLength(2);

    const carol = await connect(code);
    send(carol, { type: 'hello', roomCode: code, protocolVersion: 1, name: 'Carol' });
    const carolWelcome = await nextMessage(carol);
    expect(carolWelcome.type).toBe('welcome');
    await nextMessage(alice);
    await nextMessage(bob);

    send(bob, { type: 'chat', text: 'hi all' });
    const aliceChat = await nextMessage(alice);
    expect(aliceChat).toMatchObject({ type: 'chat', message: { text: 'hi all' } });
    const carolChat = await nextMessage(carol);
    expect(carolChat).toMatchObject({ type: 'chat', message: { text: 'hi all' } });

    alice.close();
    bob.close();
    carol.close();
  });

  it('restores the same playerId and a full snapshot on reconnect with a token', async () => {
    const code = await createRoom();
    const ws1 = await connect(code);
    send(ws1, { type: 'hello', roomCode: code, protocolVersion: 1, name: 'Alice' });
    const welcome = await nextMessage(ws1);
    if (welcome.type !== 'welcome' || !welcome.token) throw new Error('expected a token');
    ws1.close();

    const ws2 = await connect(code);
    send(ws2, { type: 'hello', roomCode: code, protocolVersion: 1, token: welcome.token });
    const reconnected = await nextMessage(ws2);
    expect(reconnected).toMatchObject({ type: 'welcome', playerId: welcome.playerId });
    if (reconnected.type === 'welcome') {
      expect(reconnected.snapshot.players).toHaveLength(1);
    }
    ws2.close();
  });

  it('survives the Durable Object being evicted and woken', async () => {
    const code = await createRoom();
    const ws1 = await connect(code);
    send(ws1, { type: 'hello', roomCode: code, protocolVersion: 1, name: 'Alice' });
    const welcome = await nextMessage(ws1);
    if (welcome.type !== 'welcome' || !welcome.token) throw new Error('expected a token');

    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    await evictDurableObject(stub, { webSockets: 'close' });

    const ws2 = await connect(code);
    send(ws2, { type: 'hello', roomCode: code, protocolVersion: 1, token: welcome.token });
    const reconnected = await nextMessage(ws2);
    expect(reconnected).toMatchObject({ type: 'welcome', playerId: welcome.playerId });
    if (reconnected.type === 'welcome') {
      expect(reconnected.snapshot.players).toHaveLength(1);
      expect(reconnected.snapshot.players[0]).toMatchObject({ name: 'Alice', isHost: true });
    }
    ws2.close();
  }, 8000);

  it('closes a socket that never sends a valid hello within 5 seconds', async () => {
    const code = await createRoom();
    const ws = await connect(code);
    const closed = new Promise<number>((resolve) => {
      ws.addEventListener('close', (event) => resolve(event.code), { once: true });
    });
    expect(await closed).toBe(4000);
  }, 8000);
});
