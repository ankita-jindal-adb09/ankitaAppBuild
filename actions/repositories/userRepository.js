const { withUsersCollection } = require('../utils/database');
const { ObjectId } = require('bson');

async function findUserByEmail(params, email) {
  return withUsersCollection(params, async (users) => users.find({ email }).limit(1).next());
}

async function findUserByEmailOrUsername(params, email, username) {
  return withUsersCollection(params, async (users) =>
    users.find({ $or: [{ email }, { username }] }).limit(1).next()
  );
}

async function findUserById(params, id) {
  const filter = ObjectId.isValid(id)
    ? { $or: [{ id }, { _id: new ObjectId(id) }] }
    : { id };
  return withUsersCollection(params, async (users) => users.find(filter).limit(1).next());
}

async function createUser(params, user) {
  return withUsersCollection(params, async (users) => users.insertOne(user));
}

module.exports = {
  findUserByEmail,
  findUserByEmailOrUsername,
  findUserById,
  createUser,
};
