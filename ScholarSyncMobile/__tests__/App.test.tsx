/**
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { supabase } from '../src/supabase';

jest.mock('react-native-document-picker', () => ({}));
jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}));

const getSession = supabase.auth.getSession as jest.Mock;

async function renderedText() {
  let tree: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  const text = tree!.root.findAllByType(Text).map((node) => node.props.children);
  await ReactTestRenderer.act(() => tree.unmount());
  return text;
}

test('asks signed-out users to sign in', async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  expect(await renderedText()).toContain('Welcome back');
});

test('lists the documents of a signed-in user', async () => {
  getSession.mockResolvedValue({
    data: { session: { access_token: 'token', user: { id: 'u' } } },
  });
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      documents: [{ id: 'd', original_name: 'Lecture 1.pdf', status: 'ready' }],
    }),
  });
  globalThis.fetch = fetchMock as any;

  expect(await renderedText()).toContain('Lecture 1.pdf');
  expect(fetchMock.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer token');
});
