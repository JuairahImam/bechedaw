// Test helper: signs an already-expired JWT with the real Better Auth keys.
// The token is written to stdout only; never logged or persisted.
const realLog = console.log;
console.log = () => {};

const db = await import(`file://${process.cwd()}/dist/config/database.js`);
const { createAuth } = await import(`file://${process.cwd()}/dist/lib/auth.js`);

await db.connectDatabase();
const auth = createAuth();

const token = (
  await auth.api.signJWT({
    body: {
      payload: { sub: 'expired-test', email: 'expired@example.com', name: 'Expired' },
      overrideOptions: { jwt: { expirationTime: '-1 hour' } },
    },
  })
).token;

await db.disconnectDatabase();
console.log = realLog;
process.stdout.write(token);
process.exit(0);
