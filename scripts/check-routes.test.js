/**
 * Logged-out and cross-user checks for the flashcard and chat routes.
 *
 * Uses TEST_MONGO_URI only. Refuses to start if that value is missing or
 * matches MONGO_URI in the project .env.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/palabrotas_route_check npm run check:routes
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.CHECK_ROUTES_PORT || '5057';
const BASE = `http://127.0.0.1:${PORT}`;

function readDotEnvValue(name) {
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return null;
  const line = fs.readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${name}=`));
  if (!line) return null;
  return line.slice(name.length + 1).trim().replace(/^['"]|['"]$/g, '');
}

function cookieFrom(response, previous = '') {
  const setCookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [];
  const fresh = setCookies.map((value) => value.split(';')[0]).filter(Boolean);
  if (!fresh.length) return previous;
  const jar = new Map();
  for (const part of previous.split(';').map((item) => item.trim()).filter(Boolean)) {
    const [key, ...rest] = part.split('=');
    jar.set(key, rest.join('='));
  }
  for (const part of fresh) {
    const [key, ...rest] = part.split('=');
    jar.set(key, rest.join('='));
  }
  return [...jar.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
}

async function request(method, urlPath, { cookie = '', body } = {}) {
  const response = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return {
    status: response.status,
    json,
    cookie: cookieFrom(response, cookie),
  };
}

async function waitForServer() {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/`);
      if (response.ok) return;
      lastError = new Error(`Server responded ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw lastError || new Error('Server did not start');
}

let server;
let cookieA = '';
let cookieB = '';
let userAId = '';
let contentId = '';
let flashcardId = '';
let chatId = '';

before(async () => {
  const testUri = process.env.TEST_MONGO_URI;
  if (!testUri) {
    throw new Error(
      'TEST_MONGO_URI is required. Point it at an empty local database. This script will not use MONGO_URI.'
    );
  }
  const configuredUri = readDotEnvValue('MONGO_URI');
  if (configuredUri && configuredUri === testUri) {
    throw new Error('TEST_MONGO_URI matches MONGO_URI in .env. Refusing to run.');
  }

  server = spawn(process.execPath, ['server/index.js'], {
    cwd: root,
    env: {
      ...process.env,
      MONGO_URI: testUri,
      PORT,
      ENV: 'development',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout?.resume();
  server.stderr?.resume();

  await waitForServer();

  const stamp = Date.now();
  const registeredA = await request('POST', '/api/user/register', {
    body: {
      email: `route-check-a-${stamp}@example.com`,
      name: 'Route Check A',
      password: 'route-check-password',
    },
  });
  assert.equal(registeredA.status, 200, `register A failed: ${JSON.stringify(registeredA.json)}`);
  cookieA = registeredA.cookie;
  userAId = registeredA.json?.user?._id;
  assert.ok(userAId, 'register A did not return a user id');
  assert.ok(cookieA, 'register A did not set a session cookie');

  const registeredB = await request('POST', '/api/user/register', {
    body: {
      email: `route-check-b-${stamp}@example.com`,
      name: 'Route Check B',
      password: 'route-check-password',
    },
  });
  assert.equal(registeredB.status, 200, `register B failed: ${JSON.stringify(registeredB.json)}`);
  cookieB = registeredB.cookie;
  assert.ok(cookieB, 'register B did not set a session cookie');

  const content = await request('POST', '/api/content/addContent', {
    cookie: cookieA,
    body: {
      title: 'hola',
      description: 'hello',
      country: 'CO',
      author: 'Route Check A',
    },
  });
  assert.equal(content.status, 201, `add content failed: ${JSON.stringify(content.json)}`);
  contentId = content.json?.data?._id;
  assert.ok(contentId, 'content id missing');

  const card = await request('POST', '/api/flashcard/addFlashcard', {
    cookie: cookieA,
    body: { userId: userAId, contentId },
  });
  assert.equal(card.status, 201, `add flashcard failed: ${JSON.stringify(card.json)}`);
  flashcardId = card.json?.flashcard?._id;
  assert.ok(flashcardId, 'flashcard id missing');

  const chat = await request('POST', '/api/chat/new', {
    cookie: cookieA,
    body: { userId: userAId, title: 'route check' },
  });
  assert.equal(chat.status, 201, `create chat failed: ${JSON.stringify(chat.json)}`);
  chatId = chat.json?._id;
  assert.ok(chatId, 'chat id missing');
  assert.equal(String(chat.json.userId), String(userAId));
});

after(async () => {
  if (server && !server.killed) {
    server.kill();
  }
  const testUri = process.env.TEST_MONGO_URI;
  if (!testUri || testUri === readDotEnvValue('MONGO_URI')) return;
  const match = testUri.match(/^(mongodb(?:\+srv)?:\/\/[^/?]+)\/([^?]*)/);
  const dbName = match?.[2];
  if (!dbName || !dbName.startsWith('palabrotas_route_check')) return;
  await new Promise((resolve) => setTimeout(resolve, 400));
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(testUri);
  if (mongoose.connection.name !== dbName) {
    await mongoose.disconnect();
    throw new Error('Refusing to drop a database whose name does not match TEST_MONGO_URI');
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('logged-out requests', () => {
  it('rejects every changed flashcard and chat route with 401', async () => {
    const calls = [
      ['GET', `/api/flashcard/getFlashcards/${userAId}`],
      ['GET', `/api/flashcard/getDueFlashcards/${userAId}`],
      ['POST', '/api/flashcard/addFlashcard', { userId: userAId, contentId }],
      ['PUT', `/api/flashcard/updateFlashcardReview/${flashcardId}`, { quality: 'Good' }],
      ['GET', `/api/flashcard/previewIntervals/${flashcardId}`],
      ['POST', '/api/chat/new', { title: 'nope' }],
      ['POST', '/api/chat/send', { chatId, userId: userAId, message: 'hola' }],
    ];

    for (const [method, urlPath, body] of calls) {
      const result = await request(method, urlPath, { body });
      assert.equal(result.status, 401, `${method} ${urlPath} returned ${result.status}`);
    }
  });
});

describe('user B cannot use user A data', () => {
  it('cannot read, add, review, or preview user A flashcards', async () => {
    const reads = await request('GET', `/api/flashcard/getFlashcards/${userAId}`, { cookie: cookieB });
    assert.equal(reads.status, 403);

    const due = await request('GET', `/api/flashcard/getDueFlashcards/${userAId}`, { cookie: cookieB });
    assert.equal(due.status, 403);

    const add = await request('POST', '/api/flashcard/addFlashcard', {
      cookie: cookieB,
      body: { userId: userAId, contentId },
    });
    assert.equal(add.status, 403);

    const review = await request('PUT', `/api/flashcard/updateFlashcardReview/${flashcardId}`, {
      cookie: cookieB,
      body: { quality: 'Good' },
    });
    assert.equal(review.status, 403);

    const preview = await request('GET', `/api/flashcard/previewIntervals/${flashcardId}`, {
      cookie: cookieB,
    });
    assert.equal(preview.status, 403);
  });

  it('cannot send into user A chat', async () => {
    const sent = await request('POST', '/api/chat/send', {
      cookie: cookieB,
      body: { chatId, userId: userAId, message: 'hola' },
    });
    assert.equal(sent.status, 403);
  });
});
