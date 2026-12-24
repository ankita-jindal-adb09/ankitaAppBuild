jest.mock('../actions/utils/database', () => ({
  withProductsCollection: jest.fn(),
}));

const { withProductsCollection } = require('../actions/utils/database');
const { getProductById } = require('../actions/repositories/productRepository');

const cursor = {
  limit: jest.fn(),
  next: jest.fn(),
};

const collection = {
  find: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  cursor.limit.mockReturnValue(cursor);
  collection.find.mockReturnValue(cursor);
  withProductsCollection.mockImplementation(async (_params, callback) => callback(collection));
});

test('returns null when the product ID does not exist', async () => {
  cursor.next.mockResolvedValue(null);

  await expect(getProductById({}, 'PROD-NEW')).resolves.toBeNull();
  expect(collection.find).toHaveBeenCalledWith({ productId: 'PROD-NEW' });
  expect(cursor.limit).toHaveBeenCalledWith(1);
});

test('returns the product when the ID matches', async () => {
  const product = { productId: 'PROD-EXISTING' };
  cursor.next.mockResolvedValue(product);

  await expect(getProductById({}, product.productId)).resolves.toBe(product);
});
