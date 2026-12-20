import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Compile the TypeScript modules into a temporary ESM directory so these
// tests can run with Node's built-in test runner without adding a test framework.
const compiledDirectory = await mkdtemp(join(tmpdir(), 'medium-fetch-service-'));

for (const fileName of ['constants.ts', 'serverResponse.ts', 'fetchService.ts']) {
  const source = await readFile(new URL(`../src/${fileName}`, import.meta.url), 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      verbatimModuleSyntax: true
    },
    fileName
  });

  // Node ESM requires file extensions on relative imports. Vite/TypeScript
  // resolve the extensionless source import in the application itself.
  const output = result.outputText
    .replace(/from\s+(['"])\.\/constants\1/g, 'from "./constants.js"')
    .replace(/from\s+(['"])\.\/serverResponse\1/g, 'from "./serverResponse.js"');
  await writeFile(join(compiledDirectory, fileName.replace(/\.ts$/, '.js')), output);
}

await writeFile(join(compiledDirectory, 'package.json'), '{"type":"module"}');
const { fetchMediumRSSFeed, REQUEST_TIMEOUT_MS } = await import(
  pathToFileURL(join(compiledDirectory, 'fetchService.js')).href
);

after(async () => {
  await rm(compiledDirectory, { recursive: true, force: true });
});

let originalFetch;
let originalSetTimeout;
let originalClearTimeout;

beforeEach(() => {
  originalFetch = globalThis.fetch;
  originalSetTimeout = globalThis.setTimeout;
  originalClearTimeout = globalThis.clearTimeout;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
});

const validResponse = {
  message: {
    category: [],
    description: 'Example author',
    items: [],
    image: 'https://example.com/avatar.png',
    link: 'https://medium.com/@example',
    title: 'Example'
  }
};

test('returns parsed data and sends a GET request without a Content-Type header', async () => {
  let requestedUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestedUrl = url;
    requestOptions = options;
    return new Response(JSON.stringify(validResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const result = await fetchMediumRSSFeed(' @example ');

  assert.deepEqual(result, validResponse);
  assert.equal(requestedUrl, 'https://medium-article-fetcher.onrender.com/medium/example');
  assert.equal(requestOptions.method, 'GET');
  assert.equal(requestOptions.headers, undefined);
  assert.ok(requestOptions.signal instanceof AbortSignal);
});

test('rejects empty usernames with a Promise rejection', async () => {
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response('{}');
  };

  const result = fetchMediumRSSFeed('   ');
  assert.equal(typeof result.then, 'function');
  await assert.rejects(result, /Please enter a Medium username/);
  assert.equal(fetchCalled, false);
});

test('encodes usernames before adding them to the endpoint', async () => {
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return new Response(JSON.stringify(validResponse), { status: 200 });
  };

  await fetchMediumRSSFeed('writer name');
  assert.equal(
    requestedUrl,
    'https://medium-article-fetcher.onrender.com/medium/writer%20name'
  );
});

for (const status of [404, 500]) {
  test(`reports HTTP ${status} responses as server errors`, async () => {
    globalThis.fetch = async () => new Response('Unavailable', {
      status,
      statusText: status === 404 ? 'Not Found' : 'Internal Server Error'
    });

    await assert.rejects(fetchMediumRSSFeed('example'), new RegExp(String(status)));
  });
}

test('classifies fetch TypeErrors as network errors', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };

  await assert.rejects(fetchMediumRSSFeed('example'), /Unable to connect to the server/);
});

test('classifies body-read TypeErrors as network errors, not invalid JSON', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => {
      throw new TypeError('connection lost while reading the body');
    }
  });

  await assert.rejects(fetchMediumRSSFeed('example'), /Unable to connect to the server/);
});

test('classifies malformed JSON as an invalid server response', async () => {
  globalThis.fetch = async () => new Response('{ malformed json', { status: 200 });

  await assert.rejects(fetchMediumRSSFeed('example'), /malformed JSON/);
});

test('filters malformed article entries from a successful API response', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    message: {
      link: 'https://medium.com/@example',
      items: [
        { title: 'Article without a link' },
        { title: 'Valid article', link: 'https://medium.com/@example/valid', published: 1_700_000_000 }
      ]
    }
  }), { status: 200 });

  const result = await fetchMediumRSSFeed('example');

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'Valid article');
});

test('retains valid articles when optional category metadata is missing', async () => {
  const responseWithoutCategory = {
    message: {
      link: 'https://medium.com/@example',
      items: [{
        title: 'Article without a category',
        link: 'https://medium.com/@example/article'
      }]
    }
  };
  globalThis.fetch = async () => new Response(JSON.stringify(responseWithoutCategory), { status: 200 });

  const result = await fetchMediumRSSFeed('example');

  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].category, undefined);
});

test('accepts the backend RSS shape with object enclosures and a scalar feed category', async () => {
  const rssToJsonResponse = {
    message: {
      category: 'Technology',
      link: 'https://medium.com/@example',
      items: [{
        title: 'Story with an RSS enclosure',
        link: 'https://medium.com/@example/story',
        enclosures: [{
          url: 'https://cdn.example.com/story-image.jpg',
          type: 'image/jpeg',
          length: '4096'
        }]
      }]
    }
  };

  globalThis.fetch = async () => new Response(JSON.stringify(rssToJsonResponse), { status: 200 });

  const result = await fetchMediumRSSFeed('example');

  assert.deepEqual(result.message.category, ['Technology']);
  assert.equal(result.message.items[0].title, 'Story with an RSS enclosure');
  assert.equal(Object.hasOwn(result.message.items[0], 'enclosures'), false);
});

test('ignores malformed feed-level category metadata in an API response', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    message: {
      category: { unexpected: 'object' },
      link: 'https://medium.com/@example',
      items: [{
        title: 'Valid article',
        link: 'https://medium.com/@example/valid'
      }]
    }
  }), { status: 200 });

  const result = await fetchMediumRSSFeed('example');

  assert.equal(result.message.category, undefined);
  assert.equal(result.message.items.length, 1);
  assert.equal(result.message.items[0].title, 'Valid article');
});

test('reports AbortError objects even when they are not Error instances', async () => {
  globalThis.fetch = async () => {
    throw { name: 'AbortError' };
  };

  await assert.rejects(fetchMediumRSSFeed('example'), (error) => {
    assert.equal(error.name, 'AbortError');
    assert.match(error.message, /cancelled/);
    return true;
  });
});

test('does not start a request when the supplied signal is already aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response(JSON.stringify(validResponse));
  };

  await assert.rejects(fetchMediumRSSFeed('example', controller.signal), { name: 'AbortError' });
  assert.equal(fetchCalled, false);
});

test('forwards caller cancellation while the request is in progress', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    }, { once: true });
  });

  const request = fetchMediumRSSFeed('example', controller.signal);
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
});

test('preserves cancellation that happens while the response body is being read', async () => {
  const controller = new AbortController();
  let bodyReadStarted;
  const bodyStarted = new Promise((resolve) => {
    bodyReadStarted = resolve;
  });

  globalThis.fetch = async (_url, options) => ({
    ok: true,
    json: () => {
      bodyReadStarted();
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        }, { once: true });
      });
    }
  });

  const request = fetchMediumRSSFeed('example', controller.signal);
  await bodyStarted;
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
});

test('uses the documented 60-second timeout', () => {
  assert.equal(REQUEST_TIMEOUT_MS, 60_000);
});

test('reports timeout separately from user cancellation', async () => {
  let timeoutCallback;
  let clearedTimeout;
  globalThis.setTimeout = (callback) => {
    timeoutCallback = callback;
    return 123;
  };
  globalThis.clearTimeout = (timeoutId) => {
    clearedTimeout = timeoutId;
  };
  globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    }, { once: true });
  });

  const request = fetchMediumRSSFeed('example');
  assert.equal(typeof timeoutCallback, 'function');
  timeoutCallback();

  await assert.rejects(request, /timed out after 60 seconds/);
  assert.equal(clearedTimeout, 123);
});

test('clears its timeout and removes the caller abort listener after success', async () => {
  let clearedTimeout;
  let addCount = 0;
  let removeCount = 0;
  const controller = new AbortController();
  const signal = controller.signal;
  const originalAdd = signal.addEventListener.bind(signal);
  const originalRemove = signal.removeEventListener.bind(signal);
  signal.addEventListener = (...args) => {
    addCount += 1;
    return originalAdd(...args);
  };
  signal.removeEventListener = (...args) => {
    removeCount += 1;
    return originalRemove(...args);
  };
  globalThis.clearTimeout = (timeoutId) => {
    clearedTimeout = timeoutId;
  };
  globalThis.setTimeout = () => 456;
  globalThis.fetch = async () => new Response(JSON.stringify(validResponse), { status: 200 });

  await fetchMediumRSSFeed('example', signal);

  assert.equal(clearedTimeout, 456);
  assert.equal(addCount, 1);
  assert.equal(removeCount, 1);
});
