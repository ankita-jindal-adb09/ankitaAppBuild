const {
  withProductsCollection,
} = require('../utils/database');

async function getProducts(params, options) {
  return withProductsCollection(params, async (collection) => {
    const {
      filter,
      sort,
      skip,
      limit,
    } = options;

    const cursor = collection
      .find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit);

    const products = await cursor.toArray();

    const total = await collection.countDocuments(filter);

    return {
      products,
      total,
    };
  });
}

async function getProductById(params, id) {
  return withProductsCollection(params, async (collection) => {
    return collection.find({ productId: id }).limit(1).next();
  });
}

async function getSequentialProductIds(params) {
  return withProductsCollection(params, async (collection) =>
    collection
      .find({ productId: { $regex: '^PERF[0-9]+$' } })
      .project({ productId: 1 })
      .toArray()
  );
}

async function createProduct(params, product) {
  return withProductsCollection(params, async (collection) => {
    return collection.insertOne(product);
  });
}

async function updateProduct(params, productId, changes) {
  return withProductsCollection(params, async (collection) => {
    return collection.updateOne({ productId }, { $set: changes });
  });
}

async function deleteProduct(params, productId) {
  return withProductsCollection(params, async (collection) => {
    return collection.deleteOne({ productId });
  });
}

module.exports = {
  getProducts,
  getProductById,
  getSequentialProductIds,
  createProduct,
  updateProduct,
  deleteProduct,
};
