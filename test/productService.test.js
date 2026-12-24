jest.mock('../actions/repositories/productRepository', () => ({
  getProducts: jest.fn(),
  getProductById: jest.fn(),
  getSequentialProductIds: jest.fn(),
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  deleteProduct: jest.fn(),
}));

const repository = require('../actions/repositories/productRepository');
const service = require('../actions/services/productService');

const params = {};
const product = {
  productId: 'SKU-1',
  name: 'Perfume',
  description: 'A fragrance product',
  category: 'Perfume',
  price: 25,
  stock: 3,
};

beforeEach(() => {
  jest.clearAllMocks();
  repository.getSequentialProductIds.mockResolvedValue([]);
});

test('creates a validated product with active status and timestamps', async () => {
  repository.getProductById.mockResolvedValue(null);
  repository.getSequentialProductIds.mockResolvedValue([
    { productId: 'PERF029' },
    { productId: 'PERF028' },
  ]);

  const productId = await service.createProduct(params, product);

  expect(productId).toBe('PERF030');
  expect(repository.createProduct).toHaveBeenCalledWith(
    params,
    expect.objectContaining({
      productId,
      isActive: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
  );
});

test('starts at PERF001 for an empty sequence and increments numeric suffixes', async () => {
  repository.getProductById.mockResolvedValue(null);

  await service.createProduct(params, product);
  expect(repository.createProduct.mock.calls[0][1].productId).toBe('PERF001');

  repository.createProduct.mockClear();
  repository.getSequentialProductIds.mockResolvedValue([
    { productId: 'PERF999' },
    { productId: 'PERF1000' },
    { productId: 'PERF029' },
    { productId: 'OTHER-1001' },
  ]);
  await service.createProduct(params, product);

  expect(repository.createProduct.mock.calls[0][1].productId).toBe('PERF1001');
});

test('rejects duplicate and invalid product creation', async () => {
  repository.getProductById.mockResolvedValue(product);
  await expect(service.createProduct(params, product)).rejects.toMatchObject({ statusCode: 409 });

  repository.getProductById.mockResolvedValue(null);
  await expect(service.createProduct(params, { ...product, price: -1 })).rejects.toThrow(
    'Price must be a non-negative number'
  );
  await expect(service.createProduct(params, { ...product, description: 'short' })).rejects.toThrow(
    'Description must contain 10-5000 characters'
  );
});

test('updates only validated supplied fields and deletes by product ID', async () => {
  repository.getProductById.mockResolvedValue(product);
  repository.updateProduct.mockResolvedValue({ matchedCount: 1 });
  repository.deleteProduct.mockResolvedValue({ deletedCount: 1 });

  await service.updateProduct(params, { productId: 'sku-1', name: 'New Perfume' });
  await service.deleteProduct(params, 'sku-1');

  expect(repository.updateProduct).toHaveBeenCalledWith(
    params,
    'SKU-1',
    expect.objectContaining({ name: 'New Perfume', updatedAt: expect.any(String) })
  );
  expect(repository.deleteProduct).toHaveBeenCalledWith(params, 'SKU-1');
});

test('rejects changes to missing products and invalid update values', async () => {
  repository.getProductById.mockResolvedValue(null);
  await expect(service.updateProduct(params, { productId: 'SKU-1', name: 'Updated' })).rejects.toThrow(
    'Product not found'
  );

  repository.getProductById.mockResolvedValue(product);
  await expect(service.updateProduct(params, { productId: 'SKU-1', price: -2 })).rejects.toThrow(
    'Price must be a non-negative number'
  );
  repository.deleteProduct.mockResolvedValue({ deletedCount: 0 });
  await expect(service.deleteProduct(params, 'SKU-1')).rejects.toThrow('Product not found');
});

test('filters inactive products from PLP and PDP results', async () => {
  repository.getProducts.mockResolvedValue({ products: [], total: 0 });
  repository.getProductById.mockResolvedValue({ ...product, isActive: false });

  await service.listProducts(params);
  const result = await service.getDetails(params, 'SKU-1');

  expect(repository.getProducts.mock.calls[0][1].filter).toEqual({ isActive: { $ne: false } });
  expect(result).toBeNull();
});

test('matches category filters without case sensitivity and treats input literally', async () => {
  repository.getProducts.mockResolvedValue({ products: [], total: 0 });

  await service.listProducts(params, { category: '  Per.fumes  ' });

  expect(repository.getProducts.mock.calls[0][1].filter.category).toEqual({
    $regex: '^Per\\.fumes$',
    $options: 'i',
  });
});
