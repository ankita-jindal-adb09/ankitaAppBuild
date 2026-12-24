const { buildSchema } = require('graphql');

const schema = buildSchema(`
  type User {
    id: ID!
    name: String!
    username: String
    firstName: String
    lastName: String
    email: String!
    role: String!
    createdAt: String
  }

  input SignupInput {
    username: String!
    firstName: String!
    lastName: String!
    email: String!
    password: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input ProductInput {
    name: String!
    brand: String
    description: String!
    category: String!
    price: Float!
    stock: Int!
    imageUrl: String
  }

  input ProductUpdateInput {
    productId: String!
    name: String
    brand: String
    description: String
    category: String
    price: Float
    stock: Int
    imageUrl: String
  }

  type SignupResponse {
    success: Boolean!
    message: String!
    user: User!
  }

  type LoginResponse {
    success: Boolean!
    message: String!
    token: String!
    tokenType: String!
    expiresIn: Int!
    user: User!
  }

  type Product {
    productId: String!
    name: String!
    brand: String
    description: String
    category: String
    price: Float!
    stock: Int
    imageUrl: String
    createdAt: String
    updatedAt: String
  }

  type Pagination {
    page: Int!
    limit: Int!
    total: Int!
    totalPages: Int!
  }

  type ProductList {
    items: [Product!]!
    pagination: Pagination!
  }

  type MutationResponse {
    success: Boolean!
    message: String!
    productId: String
  }

  type Query {
    me: User
    products(search: String, category: String, sort: String, page: Int, limit: Int): ProductList!
    product(id: ID!): Product
  }

  type Mutation {
    signup(input: SignupInput!): SignupResponse!
    login(input: LoginInput!): LoginResponse!
    createProduct(input: ProductInput!): MutationResponse!
    updateProduct(input: ProductUpdateInput!): MutationResponse!
    deleteProduct(productId: String!): MutationResponse!
  }
`);

module.exports = schema;
