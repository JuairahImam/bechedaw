import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

const SERVER = process.cwd();
const db = await import(`file://${SERVER}/dist/config/database.js`);
const indexes = await import(`file://${SERVER}/dist/lib/ensure-indexes.js`);
const { CategoryModel } = await import(`file://${SERVER}/dist/models/category.model.js`);
const { ListingModel } = await import(`file://${SERVER}/dist/models/listing.model.js`);
const { ReviewModel } = await import(`file://${SERVER}/dist/models/review.model.js`);
const { WishlistModel } = await import(`file://${SERVER}/dist/models/wishlist.model.js`);
const { OrderModel } = await import(`file://${SERVER}/dist/models/order.model.js`);
const { PaymentModel } = await import(`file://${SERVER}/dist/models/payment.model.js`);
const { seedCategories } = await import(`file://${SERVER}/dist/scripts/seed-categories.js`);
const { Types } = await import('mongoose');

const oid = () => new Types.ObjectId();
const listingData = (overrides = {}) => ({
  seller: oid(),
  title: 'Pre-owned bicycle',
  slug: `bicycle-${oid().toString()}`,
  description: 'A well maintained bicycle in good condition.',
  category: oid(),
  price: 150000,
  originalPrice: 200000,
  condition: 'GOOD',
  images: [{ url: 'https://example.com/a.jpg', publicId: 'img-1', alt: 'front', sortOrder: 0 }],
  location: { division: 'Dhaka', district: 'Dhaka', area: 'Banani' },
  ...overrides,
});
const orderData = (overrides = {}) => {
  const buyer = oid();
  const seller = oid();
  const unitPrice = 10000;
  const quantity = 2;
  const subtotal = unitPrice * quantity;
  const deliveryFee = 500;
  return {
    orderNumber: `ORD-${oid().toString()}`,
    buyer,
    seller,
    items: [{ listing: oid(), title: 'Item', image: 'https://example.com/i.jpg', unitPrice, quantity, lineTotal: subtotal }],
    subtotal,
    deliveryFee,
    totalAmount: subtotal + deliveryFee,
    deliveryAddress: { recipient: 'Buyer', phone: '01700000000', address: 'Banani, Dhaka' },
    ...overrides,
  };
};
const paymentData = (overrides = {}) => ({
  order: oid(),
  buyer: oid(),
  seller: oid(),
  provider: 'SSLCOMMERZ',
  transactionId: `TXN-${oid().toString()}`,
  amount: 10500,
  currency: 'BDT',
  status: 'PENDING',
  ...overrides,
});

before(async () => {
  await db.connectDatabase();
  await indexes.ensureIndexes();
  await Promise.all([
    CategoryModel.deleteMany({}),
    ListingModel.deleteMany({}),
    ReviewModel.deleteMany({}),
    WishlistModel.deleteMany({}),
    OrderModel.deleteMany({}),
    PaymentModel.deleteMany({}),
  ]);
});

after(async () => {
  await db.disconnectDatabase();
});

test('model creation for all six domain models', async () => {
  const category = await CategoryModel.create({ name: 'Phones', slug: 'phones' });
  const listing = await ListingModel.create(listingData({ category: category._id }));
  const review = await ReviewModel.create({
    listing: listing._id,
    reviewer: oid(),
    seller: listing.seller,
    rating: 5,
    comment: 'Excellent condition',
  });
  const wishlist = await WishlistModel.create({ user: oid(), listing: listing._id });
  const order = await OrderModel.create(orderData());
  const payment = await PaymentModel.create(paymentData());

  assert.ok(category._id && listing._id && review._id && wishlist._id && order._id && payment._id);
});

test('required field validation', async () => {
  await assert.rejects(() => new ListingModel({}).validate());
  await assert.rejects(() => new OrderModel({}).validate());
  await assert.rejects(() => new PaymentModel({}).validate());
  await assert.rejects(() => new ReviewModel({}).validate());
});

test('invalid ObjectId references rejected', async () => {
  await assert.rejects(() => new ListingModel(listingData({ seller: 'not-an-objectid' })).validate());
  await assert.rejects(() => new OrderModel(orderData({ buyer: 'bad-id' })).validate());
});

test('invalid prices rejected', async () => {
  await assert.rejects(() => new ListingModel(listingData({ price: 0 })).validate());
  await assert.rejects(() => new ListingModel(listingData({ price: -5 })).validate());
  await assert.rejects(() => new ListingModel(listingData({ price: 10.5 })).validate());
});

test('invalid originalPrice rejected', async () => {
  await assert.rejects(() => new ListingModel(listingData({ price: 100, originalPrice: 99 })).validate());
});

test('invalid rating rejected', async () => {
  for (const rating of [0, 6, 2.5]) {
    await assert.rejects(
      () => new ReviewModel({ listing: oid(), reviewer: oid(), seller: oid(), rating, comment: 'ok' }).validate(),
    );
  }
});

test('duplicate category slug rejected', async () => {
  await CategoryModel.create({ name: 'Unique Slug Category', slug: 'unique-slug-category' });
  await assert.rejects(
    () => CategoryModel.create({ name: 'Other Name', slug: 'unique-slug-category' }),
    (error) => error?.code === 11000,
  );
});

test('duplicate wishlist entry rejected', async () => {
  const user = oid();
  const listing = oid();
  await WishlistModel.create({ user, listing });
  await assert.rejects(
    () => WishlistModel.create({ user, listing }),
    (error) => error?.code === 11000,
  );
});

test('duplicate buyer/listing review rejected', async () => {
  const listing = oid();
  const reviewer = oid();
  const base = { listing, reviewer, seller: oid(), rating: 4, comment: 'Good' };
  await ReviewModel.create(base);
  await assert.rejects(
    () => ReviewModel.create(base),
    (error) => error?.code === 11000,
  );
});

test('duplicate order number rejected', async () => {
  const data = orderData();
  await OrderModel.create(data);
  await assert.rejects(
    () => OrderModel.create(orderData({ orderNumber: data.orderNumber })),
    (error) => error?.code === 11000,
  );
});

test('duplicate transaction id rejected', async () => {
  const data = paymentData();
  await PaymentModel.create(data);
  await assert.rejects(
    () => PaymentModel.create(paymentData({ transactionId: data.transactionId })),
    (error) => error?.code === 11000,
  );
});

test('order total consistency enforced', async () => {
  await assert.rejects(() => new OrderModel(orderData({ totalAmount: 1 })).validate());
  await assert.rejects(
    () => new OrderModel(orderData({ items: [{}] })).validate(),
  );
});

test('listing defaults and moderation fields', async () => {
  const listing = await ListingModel.create(listingData({ slug: `defaults-${oid().toString()}` }));
  assert.equal(listing.status, 'PENDING');
  assert.equal(listing.isAvailable, true);
  assert.equal(listing.viewCount, 0);
  assert.equal(listing.moderatedBy, undefined);
  assert.equal(listing.moderatedAt, undefined);
  assert.ok(ListingModel.schema.path('moderatedBy'));
  assert.ok(ListingModel.schema.path('status'));
});

test('index initialization is repeatable', async () => {
  await indexes.ensureIndexes();
  const categoryIndexes = await CategoryModel.collection.indexes();
  assert.ok(categoryIndexes.some((index) => index.name === 'slug_1' && index.unique === true));

  const paymentIndexes = await PaymentModel.collection.indexes();
  assert.ok(paymentIndexes.some((index) => index.partialFilterExpression));
});

test('category seed is idempotent', async () => {
  const first = await seedCategories();
  const countAfterFirst = await CategoryModel.countDocuments();
  const second = await seedCategories();
  const countAfterSecond = await CategoryModel.countDocuments();

  assert.equal(first.total, 12);
  assert.equal(second.created, 0);
  assert.equal(countAfterFirst, countAfterSecond);
});
