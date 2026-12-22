const db = await import(`file://${process.cwd()}/dist/config/database.js`);
const { CategoryModel } = await import(`file://${process.cwd()}/dist/models/category.model.js`);

await db.connectDatabase();
const category = await CategoryModel.findOne({ isActive: true }).lean();
process.stdout.write(category ? String(category._id) : '');
await db.disconnectDatabase();
process.exit(0);
