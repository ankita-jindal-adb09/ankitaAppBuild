jest.mock('../actions/services/userService', () => ({
  registerUser: jest.fn(),
  authenticateUser: jest.fn(),
}));
jest.mock('../actions/services/tokenService', () => ({
  generateToken: jest.fn(() => 'signed-token'),
}));
jest.mock('../actions/utils/auth', () => ({
  authenticateRequest: jest.fn(),
}));
jest.mock('../actions/services/productService', () => ({
  listProducts: jest.fn(),
  getDetails: jest.fn(),
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  deleteProduct: jest.fn(),
}));

const { graphql } = require('graphql');
const schema = require('../actions/graphql/schema');
const { createResolvers } = require('../actions/graphql/resolvers');
const { authenticateRequest } = require('../actions/utils/auth');
const productService = require('../actions/services/productService');
const userService = require('../actions/services/userService');
const action = require('../actions/graphql');

async function execute(source, params = {}, variableValues = {}) {
  return graphql({
    schema,
    source,
    rootValue: createResolvers(params),
    variableValues,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('GraphQL storefront API', () => {
  test('handles browser preflight and GraphQL POST requests', async () => {
    const preflight = await action.main({ __ow_method: 'OPTIONS' });
    const response = await action.main({
      __ow_method: 'POST',
      __ow_body: { query: '{ __typename }' },
    });

    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['Access-Control-Allow-Headers']).toContain('Authorization');
    expect(response.statusCode).toBe(200);
    expect(response.body.data.__typename).toBe('Query');
  });

  test('accepts base64-encoded JSON request bodies and rejects malformed JSON', async () => {
    const encoded = Buffer.from(JSON.stringify({ query: '{ __typename }' })).toString('base64');
    const encodedResponse = await action.main({
      __ow_method: 'POST',
      __ow_body: encoded,
    });
    const malformedResponse = await action.main({
      __ow_method: 'POST',
      __ow_body: '{not json',
    });

    expect(encodedResponse.statusCode).toBe(200);
    expect(malformedResponse.statusCode).toBe(400);
  });

  test('returns PLP data to an authenticated customer', async () => {
    authenticateRequest.mockResolvedValue({ id: 'user-1', role: 'customer' });
    productService.listProducts.mockResolvedValue({
      products: [{ productId: 'SKU-1', name: 'Perfume', price: 10 }],
      pagination: { page: 1, limit: 6, total: 1, totalPages: 1 },
    });

    const result = await execute(
      'query { products { items { productId name } pagination { total } } }',
      { __ow_headers: { authorization: 'Bearer valid' } }
    );

    expect(result.errors).toBeUndefined();
    expect(result.data.products.items[0].productId).toBe('SKU-1');
    expect(productService.listProducts).toHaveBeenCalled();
  });

  test('returns the authenticated role and PDP details', async () => {
    authenticateRequest.mockResolvedValue({
      id: 'admin-1',
      name: 'Admin User',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@example.com',
      role: 'admin',
    });
    productService.getDetails.mockResolvedValue({
      productId: 'SKU-1',
      name: 'Perfume',
    });
    const params = {
      ADMIN_EMAILS: 'admin@example.com',
      __ow_headers: { authorization: 'Bearer valid' },
    };

    const dashboard = await execute('query { me { firstName role } }', params);
    const pdp = await execute(
      'query { product(id: "SKU-1") { productId name } }',
      params
    );

    expect(dashboard.errors).toBeUndefined();
    expect(dashboard.data.me).toEqual({ firstName: 'Admin', role: 'admin' });
    expect(pdp.errors).toBeUndefined();
    expect(pdp.data.product).toEqual({ productId: 'SKU-1', name: 'Perfume' });
  });

  test('requires a valid JWT for the PDP query', async () => {
    authenticateRequest.mockRejectedValue(Object.assign(new Error('Invalid token'), { statusCode: 401 }));

    const result = await execute(
      'query { product(id: "SKU-1") { productId } }',
      { __ow_headers: { authorization: 'Bearer expired' } }
    );

    expect(result.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(productService.getDetails).not.toHaveBeenCalled();
  });

  test('allows admin CRUD mutations and forwards only GraphQL input fields', async () => {
    authenticateRequest.mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' });
    productService.createProduct.mockResolvedValue('PERF030');
    const params = { __ow_headers: { authorization: 'Bearer admin-token' } };
    const input = {
      name: 'Perfume',
      description: 'A fragrance product',
      category: 'Perfume',
      price: 25,
      stock: 3,
    };

    const created = await execute(
      'mutation Create($input: ProductInput!) { createProduct(input: $input) { success productId } }',
      params,
      { input }
    );
    const updated = await execute(
      'mutation Update($input: ProductUpdateInput!) { updateProduct(input: $input) { success } }',
      params,
      { input: { productId: 'SKU-1', name: 'Updated Perfume' } }
    );
    const deleted = await execute(
      'mutation { deleteProduct(productId: "SKU-1") { success } }',
      params
    );

    expect(created.errors).toBeUndefined();
    expect(created.data.createProduct.productId).toBe('PERF030');
    expect(updated.errors).toBeUndefined();
    expect(deleted.errors).toBeUndefined();
    expect(productService.createProduct).toHaveBeenCalledWith(params, input);
    expect(productService.updateProduct).toHaveBeenCalledWith(params, {
      productId: 'SKU-1',
      name: 'Updated Perfume',
    });
    expect(productService.deleteProduct).toHaveBeenCalledWith(params, 'SKU-1');
  });

  test('blocks product CRUD for customer role', async () => {
    authenticateRequest.mockResolvedValue({ id: 'user-1', role: 'customer' });
    const result = await execute(
      'mutation { deleteProduct(productId: "SKU-1") { success } }',
      { __ow_headers: { authorization: 'Bearer customer-token' } }
    );

    expect(result.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(productService.deleteProduct).not.toHaveBeenCalled();
  });

  test('creates an account and issues a JWT at login', async () => {
    userService.registerUser.mockResolvedValue({
      id: 'user-1',
      username: 'customer',
      firstName: 'Test',
      lastName: 'Customer',
      name: 'Test Customer',
      email: 'customer@example.com',
      role: 'customer',
    });
    userService.authenticateUser.mockResolvedValue({
      id: 'user-1',
      username: 'customer',
      firstName: 'Test',
      lastName: 'Customer',
      name: 'Test Customer',
      email: 'customer@example.com',
      role: 'customer',
    });

    const input = {
      username: 'customer',
      firstName: 'Test',
      lastName: 'Customer',
      email: 'customer@example.com',
      password: 'long-password-123',
    };
    const signup = await execute(
      'mutation Signup($input: SignupInput!) { signup(input: $input) { user { username role } } }',
      {},
      { input }
    );
    const login = await execute(
      'mutation Login($input: LoginInput!) { login(input: $input) { token user { email } } }',
      {},
      { input: { email: input.email, password: input.password } }
    );

    expect(signup.errors).toBeUndefined();
    expect(signup.data.signup.user.username).toBe('customer');
    expect(login.errors).toBeUndefined();
    expect(login.data.login.token).toBe('signed-token');
  });
});
