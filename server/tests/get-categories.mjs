const db = await import(`file://${process.cwd()}/dist/config/database.js`);
const { CategoryModel } = await import(`file://${process.cwd()}/dist/models/category.model.js`);

await db.connectDatabase();
const categories = await CategoryModel.find({ isActive: true })
  .sort({ sortOrder: 1 })
  .limit(3)
  .lean();
process.stdout.write(
  JSON.stringify(categories.map((category) => ({ id: String(category._id), slug: category.slug }))),
);
await db.disconnectDatabase();
process.exit(0);
