export async function graphqlRequest(url, query, variables = {}, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  const data = await response.json();
  const graphQLError = data.errors?.[0];
  if (!response.ok || graphQLError) {
    const error = new Error(
      graphQLError?.message || `GraphQL request failed (${response.status})`
    );
    error.code = graphQLError?.extensions?.code;
    throw error;
  }
  return data.data;
}
