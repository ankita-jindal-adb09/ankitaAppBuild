jest.mock('../actions/utils/database', () => ({
  withProductsCollection: jest.fn(),
}));
jest.mock('../actions/utils/auth', () => ({
  authenticateRequest: jest.fn(),
}));

const { withProductsCollection } = require('../actions/utils/database');
const { authenticateRequest } = require('../actions/utils/auth');
const { main } = require('../actions/graphql');

const documents = [];
const collection = {
  find: jest.fn((filter) => {
    const matches = documents.filter((document) =>
      Object.entries(filter).every(([key, value]) => {
        if (value && value.$regex) return new RegExp(value.$regex).test(document[key]);
        return document[key] === value;
      })
    );
    const cursor = {
      project: jest.fn(() => cursor),
      limit: jest.fn(() => cursor),
      next: jest.fn(async () => matches[0] || null),
      toArray: jest.fn(async () => matches),
    };
    return cursor;
  }),
  insertOne: jest.fn(async (document) => {
    documents.push(document);
    return { insertedId: 'mock-id' };
  }),
};

beforeEach(() => {
  documents.length = 0;
  jest.clearAllMocks();
  authenticateRequest.mockResolvedValue({
    id: 'admin-1',
    email: 'admin@example.com',
    role: 'admin',
  });
  withProductsCollection.mockImplementation(async (_params, callback) => callback(collection));
});

test('creates a new product through GraphQL and stores its generated ID', async () => {
  documents.push({ productId: 'PERF029' });
  const input = {
    name: 'test',
    brand: 'test',
    category: 'test',
    price: 10000,
    stock: 10,
    imageUrl: 'https://store.example/images/perfume-card.jpg',
    description: 'https://store.example/images/perfume-card.jpg',
  };
  const response = await main({
    __ow_method: 'POST',
    __ow_headers: { authorization: 'Bearer test-token' },
    __ow_body: {
      query: `
        mutation CreateProduct($input: ProductInput!) {
          createProduct(input: $input) { success productId }
        }
      `,
      variables: { input },
    },
  });

  expect(response.statusCode).toBe(200);
  expect(response.body.errors).toBeUndefined();
  expect(response.body.data.createProduct.success).toBe(true);
  expect(response.body.data.createProduct.productId).toBe('PERF030');
  expect(documents).toHaveLength(2);
  expect(documents[1]).toMatchObject({
    ...input,
    productId: response.body.data.createProduct.productId,
    isActive: true,
  });
});
