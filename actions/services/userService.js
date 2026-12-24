const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');
const {
  findUserByEmail,
  findUserByEmailOrUsername,
  createUser,
} = require('../repositories/userRepository');
const { isAdminEmail } = require('../utils/roles');

async function registerUser(params, data) {
  const username = data.username.trim().toLowerCase();
  const firstName = data.firstName.trim();
  const lastName = data.lastName.trim();
  const name = `${firstName} ${lastName}`;
  const email = data.email.trim().toLowerCase();
  const existingUser = await findUserByEmailOrUsername(params, email, username);
  if (existingUser) {
    const error = new Error('Email is already registered');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const user = {
    id: randomUUID(),
    name,
    username,
    firstName,
    lastName,
    email,
    passwordHash,
    role: isAdminEmail(params, email) ? 'admin' : 'customer',
    createdAt: new Date().toISOString(),
  };

  try {
    await createUser(params, user);
  } catch (error) {
    if (error.code === 11000) {
      const conflict = new Error('Email or username is already registered');
      conflict.statusCode = 409;
      throw conflict;
    }
    throw error;
  }
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
  };
}

async function authenticateUser(params, data) {
  const email = data.email.trim().toLowerCase();
  const user = await findUserByEmail(params, email);
  if (!user) return null;
  const isValid = await bcrypt.compare(data.password, user.passwordHash);
  return isValid ? user : null;
}

module.exports = { registerUser, authenticateUser };
