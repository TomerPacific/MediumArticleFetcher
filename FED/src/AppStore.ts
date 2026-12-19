import { writable } from 'svelte/store';
import type { Article } from './article';
import type { UserProfile } from './UserProfile';

export const shouldShowSpinner = writable(false);
export const errorMessage = writable('');
export const userProfile = writable<UserProfile | undefined>(undefined);
export const userName = writable('');
export const articles = writable<Article[]>([]);

/** Clear previous author results and errors; the active request owns loading state. */
export function clearPreviousSearchState(): void {
  errorMessage.set('');
  userProfile.set(undefined);
  userName.set('');
  articles.set([]);
}
