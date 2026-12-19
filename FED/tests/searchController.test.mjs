import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Compile the exact controller used by UserInput.svelte. Its dependencies are
// type-only imports, so the test exercises the production orchestration without
// needing a browser, Svelte component mount, or additional test framework.
const compiledDirectory = await mkdtemp(join(process.cwd(), '.test-search-controller-'));
const source = await readFile(new URL('../src/searchController.ts', import.meta.url), 'utf8');
const result = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    verbatimModuleSyntax: true
  },
  fileName: 'searchController.ts'
});

await writeFile(join(compiledDirectory, 'searchController.mjs'), result.outputText);
const { createAuthorSearchController } = await import(
  pathToFileURL(join(compiledDirectory, 'searchController.mjs')).href
);

const successResponse = {
  message: {
    link: 'https://medium.com/@new-author',
    image: 'https://example.com/new-avatar.png',
    items: [{
      title: 'A new article',
      link: 'https://medium.com/@new-author/a-new-article'
    }]
  }
};

function createState() {
  const values = {
    loading: false,
    error: 'Previous search error',
    username: 'previous-author',
    profile: {
      profileLink: 'https://medium.com/@previous-author',
      profileImg: 'https://example.com/previous-avatar.png'
    },
    articles: [{
      title: 'Previous article',
      link: 'https://medium.com/@previous-author/previous-article'
    }]
  };

  return {
    values,
    clearPreviousSearchState() {
      values.error = '';
      values.username = '';
      values.profile = undefined;
      values.articles = [];
    },
    setLoading(isLoading) {
      values.loading = isLoading;
    },
    setError(message) {
      values.error = message;
    },
    setResults(username, profile, articles) {
      values.username = username;
      values.profile = profile;
      values.articles = articles;
    }
  };
}

function createController(state, fetchArticles) {
  return createAuthorSearchController({
    state,
    fetchArticles,
    createProfile: (profileLink, profileImg) => ({ profileLink, profileImg })
  });
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function abortError() {
  const error = new Error('The request was aborted.');
  error.name = 'AbortError';
  return error;
}

after(async () => {
  await rm(compiledDirectory, { recursive: true, force: true });
});

test('successful search clears old state, commits new results, and resets loading', async () => {
  const state = createState();
  const request = deferred();
  let requestedUsername;
  let requestSignal;
  const controller = createController(state, (username, signal) => {
    requestedUsername = username;
    requestSignal = signal;
    return request.promise;
  });

  const searchPromise = controller.search('  @new-author  ');

  assert.equal(requestedUsername, 'new-author');
  assert.equal(requestSignal instanceof AbortSignal, true);
  assert.equal(state.values.loading, true);
  assert.equal(state.values.error, '');
  assert.equal(state.values.username, '');
  assert.equal(state.values.profile, undefined);
  assert.deepEqual(state.values.articles, []);

  request.resolve(successResponse);
  await searchPromise;

  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, '');
  assert.equal(state.values.username, 'new-author');
  assert.deepEqual(state.values.profile, {
    profileLink: 'https://medium.com/@new-author',
    profileImg: 'https://example.com/new-avatar.png'
  });
  assert.deepEqual(state.values.articles, successResponse.message.items);
});

test('failed search leaves previous results cleared, displays the error, and resets loading', async () => {
  const state = createState();
  const controller = createController(state, async () => {
    throw new Error('Unable to connect to the server.');
  });

  await controller.search('new-author');

  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, 'Unable to connect to the server.');
  assert.equal(state.values.username, '');
  assert.equal(state.values.profile, undefined);
  assert.deepEqual(state.values.articles, []);
});

test('cancelled search keeps old results cleared, does not display an error, and resets loading', async () => {
  const state = createState();
  let requestSignal;
  const controller = createController(state, (_username, signal) => new Promise((_resolve, reject) => {
    requestSignal = signal;
    signal.addEventListener('abort', () => reject(new Error('Underlying request stopped.')), { once: true });
  }));

  const searchPromise = controller.search('new-author');
  assert.equal(state.values.loading, true);
  assert.equal(typeof requestSignal, 'object');

  controller.cancel();
  await searchPromise;

  assert.equal(requestSignal.aborted, true);
  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, '');
  assert.equal(state.values.username, '');
  assert.equal(state.values.profile, undefined);
  assert.deepEqual(state.values.articles, []);
});

test('a response arriving after cancellation cannot commit results', async () => {
  const state = createState();
  const request = deferred();
  const controller = createController(state, () => request.promise);

  const searchPromise = controller.search('new-author');
  controller.cancel();
  request.resolve(successResponse);
  await searchPromise;

  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, '');
  assert.equal(state.values.username, '');
  assert.equal(state.values.profile, undefined);
  assert.deepEqual(state.values.articles, []);
});

test('empty username does not clear the previous successful search or call the API', async () => {
  const state = createState();
  let fetchCount = 0;
  const controller = createController(state, async () => {
    fetchCount += 1;
    return successResponse;
  });

  await controller.search('  @  ');

  assert.equal(fetchCount, 0);
  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, 'Previous search error');
  assert.equal(state.values.username, 'previous-author');
  assert.notEqual(state.values.profile, undefined);
  assert.equal(state.values.articles.length, 1);
});

test('duplicate search attempts are ignored while a request is active', async () => {
  const state = createState();
  const request = deferred();
  let fetchCount = 0;
  const controller = createController(state, () => {
    fetchCount += 1;
    return request.promise;
  });

  const firstSearch = controller.search('first-author');
  await controller.search('second-author');

  assert.equal(fetchCount, 1);
  assert.equal(state.values.loading, true);
  assert.equal(state.values.username, '');

  request.resolve(successResponse);
  await firstSearch;
  assert.equal(state.values.username, 'first-author');
  assert.equal(state.values.loading, false);
});

test('destroying the controller aborts the active request and prevents a late commit', async () => {
  const state = createState();
  const request = deferred();
  let requestSignal;
  const controller = createController(state, (_username, signal) => {
    requestSignal = signal;
    return request.promise;
  });

  const searchPromise = controller.search('new-author');
  controller.destroy();
  assert.equal(state.values.loading, false, 'destroy should release loading immediately');
  request.resolve(successResponse);
  await searchPromise;

  assert.equal(requestSignal.aborted, true);
  assert.equal(state.values.loading, false);
  assert.equal(state.values.error, '');
  assert.equal(state.values.username, '');
  assert.equal(state.values.profile, undefined);
  assert.deepEqual(state.values.articles, []);
});


test('destroyed controller cannot reset loading state owned by a newly mounted search', async () => {
  const state = createState();
  const oldRequest = deferred();
  const newRequest = deferred();
  let oldSignal;

  const oldController = createController(state, (_username, signal) => {
    oldSignal = signal;
    return oldRequest.promise;
  });
  const oldSearch = oldController.search('old-author');
  oldController.destroy();

  const newController = createController(state, () => newRequest.promise);
  const newSearch = newController.search('new-author');
  assert.equal(state.values.loading, true);

  // The old request ignores abort and resolves late. Its finally block must not
  // clear the loading state now owned by the new controller.
  oldRequest.resolve(successResponse);
  await oldSearch;

  assert.equal(oldSignal.aborted, true);
  assert.equal(state.values.loading, true);
  assert.equal(state.values.username, '');

  newRequest.resolve(successResponse);
  await newSearch;
  assert.equal(state.values.loading, false);
  assert.equal(state.values.username, 'new-author');
});
