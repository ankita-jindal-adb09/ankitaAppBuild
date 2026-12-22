const { Core } = require('@adobe/aio-sdk');
const libDb = require('@adobe/aio-lib-db');

async function withCollection(params, collectionName, callback) {
  const { generateAccessToken } = Core.AuthClient;

  const credentials = await generateAccessToken(params);

  const database = await libDb.init({
    token: credentials.access_token,
    region: params.DB_REGION || 'apac',
  });

  const client = await database.connect();

  try {
    const collection = client.collection(collectionName);

    return await callback(collection);
  } finally {
    await client.close();
  }
}

async function withUsersCollection(params, callback) {
  return withCollection(params, 'users', callback);
}

async function withProductsCollection(params, callback) {
  return withCollection(params, 'products', callback);
}

module.exports = {
  withUsersCollection,
  withProductsCollection,
};