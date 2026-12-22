const { buildSchema } = require('graphql');

const schema = buildSchema(`
  type User {
    id: ID!
    name: String!
    email: String!
    role: String!
    createdAt: String
  }

  input SignupInput {
    name: String!
    email: String!
    password: String!
  }

  input LoginInput {
    email: String!
    password: String!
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
    id: ID!
    name: String!
    description: String
    category: String
    price: Float!
    currency: String
    stock: Int
    imageUrl: String
    createdAt: String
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

  type Query {
    me: User

    products(
      search: String
      category: String
      sort: String
      page: Int
      limit: Int
    ): ProductList!

    product(id: ID!): Product
  }

  type Mutation {
    signup(input: SignupInput!): SignupResponse!
    login(input: LoginInput!): LoginResponse!
  }
`);

module.exports = schema;