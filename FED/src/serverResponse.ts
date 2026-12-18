import type { Article } from './article';

/** The validated, normalized response consumed by the application. */
export interface ServerResponse {
  message: {
    category?: string[];
    description?: string;
    items: Article[];
    image?: string;
    link: string;
    title?: string;
  };
}

/** Raised when a successful HTTP response does not match the API contract. */
export class InvalidServerResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidServerResponseError';
  }
}

/**
 * Validate unknown JSON at the API boundary and return a typed response.
 * Required fields are the fields the UI needs to render usable profile and
 * article links. Other RSS metadata remains optional.
 */
export function parseServerResponse(value: unknown): ServerResponse {
  const response = expectRecord(value, 'response');
  const message = expectRecord(response.message, 'response.message');

  const profileLink = expectHttpUrl(message.link, 'response.message.link');
  const rawItems = expectArray(message.items, 'response.message.items');
  const items = rawItems.map((item, index) => parseArticle(item, `response.message.items[${index}]`));

  // rss-to-json can represent a single category as a string and multiple
  // categories as an array. Normalize both forms for the UI.
  const category = readOptionalStringArray(message.category, 'response.message.category');
  const description = readOptionalString(message.description, 'response.message.description');
  const image = readOptionalHttpUrl(message.image, 'response.message.image');
  const title = readOptionalString(message.title, 'response.message.title');

  return {
    message: {
      ...(category !== undefined ? { category } : {}),
      ...(description !== undefined ? { description } : {}),
      items,
      ...(image !== undefined ? { image } : {}),
      link: profileLink,
      ...(title !== undefined ? { title } : {})
    }
  };
}

function parseArticle(value: unknown, path: string): Article {
  const article = expectRecord(value, path);
  const rawTitle = readOptionalString(article.title, `${path}.title`);
  const title = rawTitle?.trim() || undefined;
  const link = expectHttpUrl(article.link, `${path}.link`);

  const parsed: Article = { link };
  if (title !== undefined) parsed.title = title;

  const author = readOptionalString(article.author, `${path}.author`);
  const category = readOptionalStringArray(article.category, `${path}.category`);
  const content = readOptionalString(article.content, `${path}.content`);
  const contentEncoded = readOptionalString(article.content_encoded, `${path}.content_encoded`);
  const created = readOptionalNumber(article.created, `${path}.created`);
  const id = readOptionalString(article.id, `${path}.id`);
  const published = readOptionalNumber(article.published, `${path}.published`);
  const url = readOptionalHttpUrl(article.url, `${path}.url`);

  if (author !== undefined) parsed.author = author;
  if (category !== undefined) parsed.category = category;
  if (content !== undefined) parsed.content = content;
  if (contentEncoded !== undefined) parsed.content_encoded = contentEncoded;
  if (created !== undefined) parsed.created = created;
  if (id !== undefined) parsed.id = id;
  if (published !== undefined) parsed.published = published;
  if (url !== undefined) parsed.url = url;

  return parsed;
}

function expectRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw invalidField(path, 'must be an object');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw invalidField(path, 'must be an array');
  }

  return value;
}

function expectNonEmptyString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw invalidField(path, 'is required and must be a non-empty string');
  }

  return value.trim();
}

function expectHttpUrl(value: unknown, path: string): string {
  const url = expectNonEmptyString(value, path);
  if (!isHttpUrl(url)) {
    throw invalidField(path, 'must be an absolute HTTP or HTTPS URL');
  }

  return url;
}

function readOptionalString(value: unknown, path: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw invalidField(path, 'must be a string');
  return value;
}

function readOptionalNumber(value: unknown, path: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw invalidField(path, 'must be a finite number');
  }
  return value;
}

function readOptionalStringArray(value: unknown, path: string): string[] | undefined {
  if (value === undefined || value === null) return undefined;

  if (typeof value === 'string') {
    const category = value.trim();
    return category.length > 0 ? [category] : [];
  }

  if (!Array.isArray(value) || !value.every((item: unknown) => typeof item === 'string')) {
    throw invalidField(path, 'must be a string or an array of strings');
  }

  return value
    .map((item: string) => item.trim())
    .filter((item: string) => item.length > 0);
}

function readOptionalHttpUrl(value: unknown, path: string): string | undefined {
  const rawUrl = readOptionalString(value, path);
  if (rawUrl === undefined) return undefined;

  const url = rawUrl.trim();
  if (url.length === 0) return undefined;
  if (!isHttpUrl(url)) throw invalidField(path, 'must be an absolute HTTP or HTTPS URL');
  return url;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function invalidField(path: string, expectation: string): InvalidServerResponseError {
  return new InvalidServerResponseError(`Invalid server response: ${path} ${expectation}.`);
}
