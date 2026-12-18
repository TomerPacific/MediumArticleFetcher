/**
 * Article data returned by the Medium RSS backend.
 *
 * This is an interface rather than a class because API responses are plain
 * JSON objects; JSON.parse does not instantiate class instances.
 */
export interface Article {
  author?: string;
  /** Categories are normalized to an array by the response validator. */
  category?: string[];
  content?: string;
  content_encoded?: string;
  created?: number;
  id?: string;
  link: string;
  published?: number;
  url?: string;
  title?: string;
}
