const { withUsersCollection } = require('../utils/database');

async function findUserByEmail(params, email) {
  return withUsersCollection(params, async (users) => {
    return users.find({ email }).limit(1).next();
  });
}

async function findUserById(params, id) {
  return withUsersCollection(params, async (users) => {
    return users.find({ id }).limit(1).next();
  });
}

async function createUser(params, user) {
  return withUsersCollection(params, async (users) => {
    return users.insertOne(user);
  });
}

module.exports = {
  findUserByEmail,
  findUserById,
  createUser,
};
