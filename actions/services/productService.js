'use strict';
const {
  getProducts,
  getProductById,
  getSequentialProductIds,
  createProduct: insertProduct,
  updateProduct: updateProductDocument,
  deleteProduct: deleteProductDocument,
} = require('../repositories/productRepository');


/**
 * Validate product fields before writing to the products collection.
 */
function getProductValidationError(product) {
  if (!product || typeof product !== 'object' || Array.isArray(product)) {
    return 'Product must be an object';
  }
  if (
    typeof product.productId !== 'string' ||
    product.productId.length < 3 ||
    product.productId.length > 40 ||
    !/^[A-Z0-9_-]+$/.test(product.productId)
  ) {
    return 'Product ID must be 3-40 uppercase letters, numbers, underscores, or hyphens';
  }
  if (
    typeof product.name !== 'string' ||
    product.name.trim().length < 2 ||
    product.name.length > 150
  ) {
    return 'Name must contain 2-150 characters';
  }
  if (
    typeof product.description !== 'string' ||
    product.description.trim().length < 10 ||
    product.description.length > 5000
  ) {
    return 'Description must contain 10-5000 characters';
  }
  if (
    typeof product.price !== 'number' ||
    !Number.isFinite(product.price) ||
    product.price < 0
  ) {
    return 'Price must be a non-negative number';
  }
  if (
    typeof product.category !== 'string' ||
    product.category.trim().length < 2 ||
    product.category.length > 100
  ) {
    return 'Category must contain 2-100 characters';
  }
  if (
    product.brand !== undefined &&
    (typeof product.brand !== 'string' || product.brand.length > 100)
  ) {
    return 'Brand must be at most 100 characters';
  }
  if (!Number.isSafeInteger(product.stock) || product.stock < 0) {
    return 'Stock must be a non-negative whole number';
  }
  if (
    product.imageUrl !== undefined &&
    (
      typeof product.imageUrl !== 'string' ||
      product.imageUrl.length > 2048 ||
      !/^(https:\/\/|\/)/.test(product.imageUrl)
    )
  ) {
    return 'Image URL must start with https:// or / and be at most 2048 characters';
  }
  if (product.isActive !== undefined && typeof product.isActive !== 'boolean') {
    return 'Product active status is invalid';
  }
  for (const field of ['createdAt', 'updatedAt']) {
    if (
      product[field] !== undefined &&
      (
        typeof product[field] !== 'string' ||
        Number.isNaN(Date.parse(product[field]))
      )
    ) {
      return `${field} must be a valid date`;
    }
  }
  return null;
}


/**
 * Product listing with search, category filter, sorting and pagination
 */
async function listProducts(params, query = {}) {
  const search = String(query.search || '').trim().slice(0, 100);
  const category = String(query.category || '').trim().slice(0, 100);

  const page = Math.max(
    1,
    Math.min(10000, Number.parseInt(query.page, 10) || 1)
  );

  const limit = Math.max(
    1,
    Math.min(50, Number.parseInt(query.limit, 10) || 6)
  );

  // Only allow known sort options; productId keeps paging stable
  const allowedSorts = {
    price_asc: { price: 1, productId: 1 },
    price_desc: { price: -1, productId: 1 },
    name_asc: { name: 1, productId: 1 },
    name_desc: { name: -1, productId: 1 },
  };

  const sort = allowedSorts[query.sort] || allowedSorts.name_asc;

  const filter = { isActive: { $ne: false } };

  // Case-insensitive search by name (user input is regex-escaped)
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    filter.name = {
      $regex: escaped,
      $options: 'i',
    };
  }

  if (category) {
    const escaped = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.category = {
      $regex: `^${escaped}$`,
      $options: 'i',
    };
  }

  const result = await getProducts(params, {
    filter,
    sort,
    skip: (page - 1) * limit,
    limit,
  });

  return {
    products: result.products,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit),
    },
  };
}


/**
 * Single product by productId
 */
async function getDetails(params, id) {
  const product = await getProductById(params, id);
  return product && product.isActive !== false ? product : null;
}

function getNextProductId(products) {
  let highestNumber = '0';
  for (const product of products) {
    const match = /^PERF([0-9]+)$/.exec(product.productId);
    if (!match) continue;
    const number = match[1].replace(/^0+(?=\d)/, '');
    if (
      number.length > highestNumber.length ||
      (number.length === highestNumber.length && number > highestNumber)
    ) {
      highestNumber = number;
    }
  }

  const digits = highestNumber.split('');
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    if (digits[index] !== '9') {
      digits[index] = String(Number(digits[index]) + 1);
      break;
    }
    digits[index] = '0';
    if (index === 0) digits.unshift('1');
  }

  const suffix = digits.join('').padStart(3, '0');
  if (suffix.length > 36) {
    throw new Error('Product ID sequence exceeds supported range');
  }

  return `PERF${suffix}`;
}

async function createProduct(params, input) {
  const product = {
    ...input,
    productId: getNextProductId(await getSequentialProductIds(params)),
  };
  const validationError = getProductValidationError({ ...product, isActive: true });
  if (validationError) {
    throw new Error(validationError);
  }
  if (await getProductById(params, product.productId)) {
    const error = new Error('Product ID already exists');
    error.statusCode = 409;
    throw error;
  }
  const now = new Date().toISOString();
  const document = {
    ...product,
    name: product.name.trim(),
    category: product.category.trim(),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  if (typeof document.brand === 'string') document.brand = document.brand.trim();
  try {
    await insertProduct(params, document);
  } catch (error) {
    if (error.code === 11000) {
      const conflict = new Error('Product ID already exists');
      conflict.statusCode = 409;
      throw conflict;
    }
    throw error;
  }
  return product.productId;
}

async function updateProduct(params, input) {
  const productId = input.productId.toUpperCase();
  const existing = await getProductById(params, productId);
  if (!existing) throw new Error('Product not found');
  const changes = {};
  for (const field of ['name', 'brand', 'description', 'category', 'price', 'stock', 'imageUrl']) {
    if (input[field] !== undefined) changes[field] = input[field];
  }
  if (changes.name) changes.name = changes.name.trim();
  if (changes.category) changes.category = changes.category.trim();
  if (typeof changes.brand === 'string') changes.brand = changes.brand.trim();
  if (Object.keys(changes).length === 0) throw new Error('No valid fields provided for update');
  const validationError = getProductValidationError({ ...existing, ...changes, productId });
  if (validationError) {
    throw new Error(validationError);
  }
  changes.updatedAt = new Date().toISOString();
  const result = await updateProductDocument(params, productId, changes);
  if (!result.matchedCount) throw new Error('Product not found');
}

async function deleteProduct(params, productId) {
  const result = await deleteProductDocument(params, productId.toUpperCase());
  if (!result.deletedCount) throw new Error('Product not found');
}


module.exports = {
  listProducts,
  getDetails,
  createProduct,
  updateProduct,
  deleteProduct,
};