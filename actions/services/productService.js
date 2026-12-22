'use strict';

const {
  insertProducts,
  getProducts,
  getProductById,
} = require('../repositories/productRepository');


/**
 * Validate product according to productSchema
 */
function validateProduct(product) {
  return (
    product !== null &&
    typeof product === 'object' &&
    !Array.isArray(product) &&

    // Product ID
    typeof product.productId === 'string' &&
    product.productId.length >= 3 &&
    product.productId.length <= 40 &&
    /^[A-Z0-9_-]+$/.test(product.productId) &&

    // Product name
    typeof product.name === 'string' &&
    product.name.trim().length >= 2 &&
    product.name.length <= 150 &&

    // Description
    typeof product.description === 'string' &&
    product.description.length >= 10 &&
    product.description.length <= 5000 &&

    // Price
    typeof product.price === 'number' &&
    Number.isFinite(product.price) &&
    product.price >= 0 &&

    // Category
    typeof product.category === 'string' &&
    product.category.trim().length >= 2 &&
    product.category.length <= 100 &&

    // Optional brand
    (
      product.brand === undefined ||
      (
        typeof product.brand === 'string' &&
        product.brand.length <= 100
      )
    ) &&

    // Stock
    Number.isSafeInteger(product.stock) &&
    product.stock >= 0 &&

    // Optional image URL
    (
      product.imageUrl === undefined ||
      (
        typeof product.imageUrl === 'string' &&
        product.imageUrl.length <= 2048 &&
        /^(https:\/\/|\/)/.test(product.imageUrl)
      )
    ) &&

    // Active status
    (
      product.isActive === undefined ||
      typeof product.isActive === 'boolean'
    ) &&

    // Optional createdAt
    (
      product.createdAt === undefined ||
      (
        typeof product.createdAt === 'string' &&
        !Number.isNaN(Date.parse(product.createdAt))
      )
    ) &&

    // Optional updatedAt
    (
      product.updatedAt === undefined ||
      (
        typeof product.updatedAt === 'string' &&
        !Number.isNaN(Date.parse(product.updatedAt))
      )
    )
  );
}


/**
 * Bulk product ingestion
 */
async function ingestProducts(params, products) {

  // Validate product array
  if (
    !Array.isArray(products) ||
    products.length === 0 ||
    products.length > 100
  ) {
    throw new Error('Provide between 1 and 100 products');
  }

  // Validate each product
  if (!products.every(validateProduct)) {
    throw new Error('Invalid product information');
  }

  // Prevent duplicate product IDs within the batch
  const productIds = products.map(
    (product) => product.productId
  );

  if (new Set(productIds).size !== productIds.length) {
    throw new Error('Invalid product information');
  }

  // Generate current timestamp
  const now = new Date().toISOString();

  // Prepare database documents
  const documents = products.map((product) => {

    const document = {
      productId: product.productId,

      name: product.name.trim(),

      description: product.description,

      category: product.category.trim(),

      price: product.price,

      stock: product.stock,

      isActive:
        product.isActive === undefined
          ? true
          : product.isActive,

      createdAt: product.createdAt || now,

      updatedAt: product.updatedAt || now,
    };

    // Optional fields are only stored when provided
    if (product.brand !== undefined) {
      document.brand = product.brand.trim();
    }

    if (product.imageUrl !== undefined) {
      document.imageUrl = product.imageUrl;
    }

    return document;
  });

  await insertProducts(params, documents);

  return {
    insertedCount: documents.length,
  };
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

  const filter = {};

  // Case-insensitive search by name (user input is regex-escaped)
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    filter.name = {
      $regex: escaped,
      $options: 'i',
    };
  }

  if (category) {
    filter.category = category;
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
  return getProductById(params, id);
}


module.exports = {
  ingestProducts,
  listProducts,
  getDetails,
};