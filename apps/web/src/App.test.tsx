import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('renders the Walk the Plank heading', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Walk the Plank');
  });
});
