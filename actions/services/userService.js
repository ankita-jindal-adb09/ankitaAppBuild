const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');

const {
  findUserByEmail,
  createUser,
} = require('../repositories/userRepository');

async function registerUser(params, data) {
  const name = data.name.trim();
  const email = data.email.trim().toLowerCase();

  const existingUser = await findUserByEmail(params, email);

  if (existingUser) {
    const error = new Error('Email is already registered');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = {
    id: randomUUID(),
    name,
    email,
    passwordHash,
    role: 'customer',
    createdAt: new Date().toISOString(),
  };

  try {
    await createUser(params, user);
  } catch (error) {
    // A unique email index must enforce this against concurrent signups.
    if (error.code === 11000) {
      const conflict = new Error('Email is already registered');
      conflict.statusCode = 409;
      throw conflict;
    }

    throw error;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

async function authenticateUser(params, data) {
  const email = data.email.trim().toLowerCase();

  const user = await findUserByEmail(params, email);

  if (!user) {
    return null;
  }

  const isValid = await bcrypt.compare(
    data.password,
    user.passwordHash
  );

  return isValid ? user : null;
}

module.exports = {
  registerUser,
  authenticateUser,
};