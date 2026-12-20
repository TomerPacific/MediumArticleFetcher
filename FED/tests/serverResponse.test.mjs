import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Compile the response validator so these tests run with Node's built-in test runner.
const compiledDirectory = await mkdtemp(join(tmpdir(), 'medium-response-validator-'));
const source = await readFile(new URL('../src/serverResponse.ts', import.meta.url), 'utf8');
const result = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    verbatimModuleSyntax: true
  },
  fileName: 'serverResponse.ts'
});
await writeFile(join(compiledDirectory, 'serverResponse.js'), result.outputText);
await writeFile(join(compiledDirectory, 'package.json'), '{"type":"module"}');

const { InvalidServerResponseError, parseServerResponse } = await import(
  pathToFileURL(join(compiledDirectory, 'serverResponse.js')).href
);

after(async () => {
  await rm(compiledDirectory, { recursive: true, force: true });
});

const validPayload = () => ({
  message: {
    category: ['Technology'],
    description: 'Example author',
    items: [
      {
        title: 'A valid article',
        link: 'https://medium.com/@example/a-valid-article',
        category: ['Engineering'],
        published: 1_700_000_000,
        content: '<p>Article content</p>'
      }
    ],
    image: 'https://example.com/avatar.png',
    link: 'https://medium.com/@example',
    title: 'Example'
  }
});

test('accepts and returns a valid server response', () => {
  const payload = validPayload();
  const result = parseServerResponse(payload);

  assert.equal(result.message.link, payload.message.link);
  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'A valid article');
  assert.equal(result.message.items[0].category?.[0], 'Engineering');
});

test('accepts empty article lists and omitted optional metadata', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: []
    }
  });

  assert.deepEqual(result.message.items, []);
  assert.equal(result.message.image, undefined);
  assert.equal(result.message.description, undefined);
});

test('accepts articles without optional category and content fields', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'Minimal article',
        link: 'https://medium.com/@example/minimal-article'
      }]
    }
  });

  assert.equal(result.message.items[0].title, 'Minimal article');
  assert.equal(result.message.items[0].category, undefined);
});

test('retains articles with title, URL, and publication date but no category', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'A category-less story',
        link: 'https://medium.com/@example/category-less',
        published: 1_700_000_000
      }]
    }
  });

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'A category-less story');
  assert.equal(result.message.items[0].published, 1_700_000_000);
  assert.equal(result.message.items[0].category, undefined);
});

test('retains articles with empty category arrays', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'A story with empty categories',
        link: 'https://medium.com/@example/empty-categories',
        published: 1_700_000_000,
        category: []
      }]
    }
  });

  assert.equal(result.message.items.length, 1);
  assert.deepEqual(result.message.items[0].category, []);
});

test('normalizes a single feed category string to an array', () => {
  const result = parseServerResponse({
    message: {
      category: ' Technology ',
      link: 'https://medium.com/@example',
      items: []
    }
  });

  assert.deepEqual(result.message.category, ['Technology']);
});

test('normalizes feed category arrays and removes empty category values', () => {
  const result = parseServerResponse({
    message: {
      category: ['Technology', '  Writing ', ''],
      link: 'https://medium.com/@example',
      items: []
    }
  });

  assert.deepEqual(result.message.category, ['Technology', 'Writing']);
});

test('normalizes a single article category string to an array', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'Categorized article',
        link: 'https://medium.com/@example/article',
        category: ' Engineering '
      }]
    }
  });

  assert.deepEqual(result.message.items[0].category, ['Engineering']);
});

test('accepts rss-to-json enclosure objects without validating unused metadata', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'Article with media enclosures',
        link: 'https://medium.com/@example/article',
        enclosures: [
          {
            url: 'https://cdn.example.com/cover.jpg',
            type: 'image/jpeg',
            length: '2048'
          },
          {
            url: 'https://cdn.example.com/thumbnail.jpg',
            type: 'image/jpeg',
            medium: 'image'
          }
        ]
      }]
    }
  });

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'Article with media enclosures');
  assert.equal(Object.hasOwn(result.message.items[0], 'enclosures'), false);
});

test('rejects a non-object response', () => {
  assert.throws(
    () => parseServerResponse(null),
    (error) => error instanceof InvalidServerResponseError && /response must be an object/.test(error.message)
  );
});

test('rejects a missing message object', () => {
  assert.throws(
    () => parseServerResponse({}),
    /response\.message must be an object/
  );
});

test('rejects a missing profile link', () => {
  assert.throws(
    () => parseServerResponse({ message: { items: [] } }),
    /response\.message\.link is required/
  );
});

test('rejects a malformed or unsafe profile URL', () => {
  for (const link of ['not-a-url', 'javascript:alert(1)']) {
    assert.throws(
      () => parseServerResponse({ message: { link, items: [] } }),
      /response\.message\.link must be an absolute HTTP or HTTPS URL/
    );
  }
});

test('rejects a missing article list', () => {
  assert.throws(
    () => parseServerResponse({ message: { link: 'https://medium.com/@example' } }),
    /response\.message\.items must be an array/
  );
});

test('rejects a non-array article list', () => {
  assert.throws(
    () => parseServerResponse({ message: { link: 'https://medium.com/@example', items: {} } }),
    /response\.message\.items must be an array/
  );
});

test('filters non-object article entries without rejecting the feed', () => {
  const payload = validPayload();
  payload.message.items = [null, payload.message.items[0]];

  const result = parseServerResponse(payload);

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'A valid article');
});

test('returns an empty article list when every article entry is unusable', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [null, {}, { title: 'Unsafe', link: 'javascript:alert(1)' }]
    }
  });

  assert.deepEqual(result.message.items, []);
});

test('accepts articles without titles so the UI can display its fallback', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{ link: 'https://medium.com/@example/article' }]
    }
  });

  assert.equal(result.message.items[0].title, undefined);
});

test('normalizes blank article titles to missing so the UI fallback is used', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{ title: '   ', link: 'https://medium.com/@example/article' }]
    }
  });

  assert.equal(result.message.items[0].title, undefined);
});

test('filters articles whose supplied title has an invalid type', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [
        { title: { text: 'Unexpected object' }, link: 'https://medium.com/@example/invalid' },
        { title: 'Valid article', link: 'https://medium.com/@example/valid' }
      ]
    }
  });

  assert.deepEqual(result.message.items.map((article) => article.title), ['Valid article']);
});

test('filters articles with missing or unsafe links while retaining usable articles', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [
        { title: 'Missing link' },
        { title: 'Unsafe link', link: 'javascript:alert(1)' },
        { title: 'Relative link', link: '/relative/path' },
        { title: 'Usable article', link: 'https://medium.com/@example/usable', published: 1_700_000_000 }
      ]
    }
  });

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'Usable article');
});

test('filters articles when supplied publication metadata has an invalid type', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [
        { title: 'Invalid date', link: 'https://medium.com/@example/invalid', published: 'yesterday' },
        { title: 'Valid date', link: 'https://medium.com/@example/valid', published: 1_700_000_000 }
      ]
    }
  });

  assert.deepEqual(result.message.items.map((article) => article.title), ['Valid date']);
});

test('retains a usable article when category metadata has an unexpected shape', () => {
  const result = parseServerResponse({
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'Article with malformed category metadata',
        link: 'https://medium.com/@example/article',
        category: { name: 'Technology' }
      }]
    }
  });

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].category, undefined);
});

test('ignores unexpected feed category objects without rejecting the profile or articles', () => {
  const result = parseServerResponse({
    message: {
      category: { name: 'Technology' },
      link: 'https://medium.com/@example',
      items: [{
        title: 'A usable article',
        link: 'https://medium.com/@example/usable'
      }]
    }
  });

  assert.equal(result.message.category, undefined);
  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'A usable article');
});

test('ignores mixed invalid values in feed category arrays while retaining strings', () => {
  const result = parseServerResponse({
    message: {
      category: ['Technology', null, 42, { name: 'Writing' }, '  ', ' Engineering '],
      link: 'https://medium.com/@example',
      items: []
    }
  });

  assert.deepEqual(result.message.category, ['Technology', 'Engineering']);
});

test('normalizes empty feed categories and treats null as absent metadata', () => {
  for (const category of ['', []]) {
    const result = parseServerResponse({
      message: {
        category,
        link: 'https://medium.com/@example',
        items: []
      }
    });

    assert.deepEqual(result.message.category, []);
  }

  const resultWithNullCategory = parseServerResponse({
    message: {
      category: null,
      link: 'https://medium.com/@example',
      items: []
    }
  });

  assert.equal(resultWithNullCategory.message.category, undefined);
});

test('rejects invalid optional response metadata instead of silently accepting it', () => {
  const payload = validPayload();
  payload.message.image = 'javascript:alert(1)';

  assert.throws(
    () => parseServerResponse(payload),
    /response\.message\.image must be an absolute HTTP or HTTPS URL/
  );
});

test('trims surrounding whitespace from optional image URLs', () => {
  const payload = validPayload();
  payload.message.image = '  https://example.com/avatar.png  ';

  const result = parseServerResponse(payload);

  assert.equal(result.message.image, 'https://example.com/avatar.png');
});

test('rejects a non-string response description', () => {
  const payload = validPayload();
  payload.message.description = { text: 'unexpected object' };

  assert.throws(
    () => parseServerResponse(payload),
    /response\.message\.description must be a string/
  );
});

test('does not mutate the original response object', () => {
  const payload = validPayload();
  const before = structuredClone(payload);

  parseServerResponse(payload);

  assert.deepEqual(payload, before);
});
