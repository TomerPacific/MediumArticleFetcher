import { writable } from 'svelte/store';
import type { Article } from './article';
import type { UserProfile } from './UserProfile';

export const shouldShowSpinner = writable(false);
export const errorMessage = writable('');
export const userProfile = writable<UserProfile | undefined>(undefined);
export const userName = writable('');
export const articles = writable<Article[]>([]);
