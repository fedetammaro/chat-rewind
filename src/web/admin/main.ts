import { mount } from 'svelte';
import '../theme.css';
import './admin.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
