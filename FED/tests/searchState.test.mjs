import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Compile AppStore.ts into a temporary folder within the project so Node can
// resolve the existing svelte package without introducing a test framework.
const compiledDirectory = await mkdtemp(join(process.cwd(), '.test-search-state-'));
const source = await readFile(new URL('../src/AppStore.ts', import.meta.url), 'utf8');
const result = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    verbatimModuleSyntax: true
  },
  fileName: 'AppStore.ts'
});

await writeFile(join(compiledDirectory, 'AppStore.js'), result.outputText);
const stores = await import(pathToFileURL(join(compiledDirectory, 'AppStore.js')).href);

const {
  articles,
  errorMessage,
  clearPreviousSearchState,
  shouldShowSpinner,
  userName,
  userProfile
} = stores;

function getStoreValue(store) {
  let value;
  const unsubscribe = store.subscribe((currentValue) => {
    value = currentValue;
  });
  unsubscribe();
  return value;
}

beforeEach(() => {
  shouldShowSpinner.set(false);
  errorMessage.set('Previous search failed.');
  userProfile.set({ profileLink: 'https://medium.com/@previous', profileImg: 'https://example.com/avatar.png' });
  userName.set('previous');
  articles.set([{
    title: 'Previous article',
    link: 'https://medium.com/@previous/article'
  }]);
});

after(async () => {
  await rm(compiledDirectory, { recursive: true, force: true });
});

test('clears the previous author, articles, and error before a new search', () => {
  clearPreviousSearchState();

  assert.equal(getStoreValue(errorMessage), '');
  assert.equal(getStoreValue(userProfile), undefined);
  assert.equal(getStoreValue(userName), '');
  assert.deepEqual(getStoreValue(articles), []);
});

test('clearing previous search state does not change the loading indicator', () => {
  shouldShowSpinner.set(true);

  clearPreviousSearchState();

  assert.equal(getStoreValue(shouldShowSpinner), true);
});

test('clearing an already empty search state is safe', () => {
  clearPreviousSearchState();
  clearPreviousSearchState();

  assert.equal(getStoreValue(errorMessage), '');
  assert.equal(getStoreValue(userProfile), undefined);
  assert.equal(getStoreValue(userName), '');
  assert.deepEqual(getStoreValue(articles), []);
});
