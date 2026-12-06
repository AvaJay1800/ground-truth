import { render } from 'preact';
import './estimator.css';
import * as actions from './actions';
import * as state from './state';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);

// Development only: lets a test drive the loaders without a file picker.
if (import.meta.env.DEV) (window as unknown as { __est: unknown }).__est = { actions, state };
