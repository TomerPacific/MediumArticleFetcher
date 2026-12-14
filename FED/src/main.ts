import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');

if (!target) {
  throw new Error('Could not find the #app element to mount the application.');
}

const app = mount(App, { target });

export default app;
