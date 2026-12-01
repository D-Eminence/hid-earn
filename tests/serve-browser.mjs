// Isolated UI test server. These are deliberately invalid backend credentials.
process.env.VITE_SUPABASE_URL = 'https://health-id-test.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'ui-test-public-key';
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: 5174, strictPort: true } });
await server.listen();
