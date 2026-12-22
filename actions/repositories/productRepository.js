const {
  withProductsCollection,
} = require('../utils/database');

async function insertProducts(params, products) {
  return withProductsCollection(params, async (collection) => {
    return collection.insertMany(products);
  });
}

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
    return collection.findOne({ productId: id });
  });
}

module.exports = {
  insertProducts,
  getProducts,
  getProductById,
};
