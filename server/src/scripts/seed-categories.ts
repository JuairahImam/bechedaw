import { connectDatabase, disconnectDatabase, formatDatabaseError } from '../config/database.js';
import { env, validateEnv } from '../config/env.js';
import { CategoryModel } from '../models/category.model.js';

/** Small, useful starting set for a Bangladesh pre-owned marketplace. */
export const SEED_CATEGORIES = [
  { name: 'Mobile Phones', slug: 'mobile-phones', description: 'Phones, tablets and accessories', sortOrder: 10 },
  { name: 'Computers & Laptops', slug: 'computers-laptops', description: 'Laptops, desktops and peripherals', sortOrder: 20 },
  { name: 'Home & Furniture', slug: 'home-furniture', description: 'Furniture and home decor', sortOrder: 30 },
  { name: 'Fashion & Clothing', slug: 'fashion-clothing', description: 'Clothing, shoes and bags', sortOrder: 40 },
  { name: 'Electronics & Appliances', slug: 'electronics-appliances', description: 'TVs, refrigerators and appliances', sortOrder: 50 },
  { name: 'Vehicles', slug: 'vehicles', description: 'Cars, motorcycles and parts', sortOrder: 60 },
  { name: 'Books & Hobbies', slug: 'books-hobbies', description: 'Books, toys and collectibles', sortOrder: 70 },
  { name: 'Baby & Kids', slug: 'baby-kids', description: 'Baby gear and children’s items', sortOrder: 80 },
  { name: 'Beauty & Personal Care', slug: 'beauty-personal-care', description: 'Beauty and grooming products', sortOrder: 90 },
  { name: 'Sports & Outdoor', slug: 'sports-outdoor', description: 'Sports gear and outdoor equipment', sortOrder: 100 },
  { name: 'Tools & Garden', slug: 'tools-garden', description: 'Tools, gardening and DIY equipment', sortOrder: 110 },
  { name: 'Others', slug: 'others', description: 'Items that do not fit elsewhere', sortOrder: 120 },
] as const;

/** Idempotent upsert by slug. Never deletes and never seeds users or credentials. */
export const seedCategories = async (): Promise<{ created: number; updated: number; total: number }> => {
  let created = 0;
  let updated = 0;

  for (const category of SEED_CATEGORIES) {
    const result = await CategoryModel.updateOne(
      { slug: category.slug },
      {
        $setOnInsert: { parentCategory: null },
        $set: {
          name: category.name,
          description: category.description,
          isActive: true,
          sortOrder: category.sortOrder,
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) created += 1;
    else updated += 1;
  }

  return { created, updated, total: SEED_CATEGORIES.length };
};

const isMain = (): boolean => {
  const entry = process.argv[1];
  return typeof entry === 'string' && /seed-categories\.(ts|js)$/.test(entry);
};

if (isMain()) {
  const run = async (): Promise<void> => {
    validateEnv();

    if (env.nodeEnv === 'production' || env.nodeEnv === 'staging') {
      throw new Error('Category seeding is disabled in production and staging.');
    }
    if (!process.argv.includes('--confirm')) {
      throw new Error('Refusing to seed without explicit --confirm flag.');
    }

    await connectDatabase();
    try {
      const result = await seedCategories();
      console.log(`[seed] categories: ${result.created} created, ${result.updated} updated, ${result.total} total`);
    } finally {
      await disconnectDatabase();
    }
  };

  run().catch((error: unknown) => {
    console.error('[seed failed]', formatDatabaseError(error));
    process.exit(1);
  });
}
