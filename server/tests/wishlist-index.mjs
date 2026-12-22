const db = await import(`file://${process.cwd()}/dist/config/database.js`);
const { WishlistModel } = await import(`file://${process.cwd()}/dist/models/wishlist.model.js`);

await db.connectDatabase();
const indexes = await WishlistModel.collection.indexes();
const unique = indexes.find(
  (index) =>
    index.unique === true &&
    index.key?.user === 1 &&
    index.key?.listing === 1 &&
    Object.keys(index.key).length === 2,
);
process.stdout.write(unique ? 'UNIQUE_COMPOUND_OK' : 'MISSING_UNIQUE_COMPOUND');
await db.disconnectDatabase();
process.exit(0);
