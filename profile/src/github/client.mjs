// Thin GitHub API client: GraphQL + REST with a small retry for rate limits and 5xx.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function client(token) {
  if (!token) throw new Error("Set GITHUB_TOKEN (or PROFILE_TOKEN)");
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "profile-cards" };

  async function request(url, init, attempt = 0) {
    const res = await fetch(url, { ...init, headers: { ...headers, ...init?.headers } });
    const retryable = res.status >= 500 || res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0");
    if (retryable && attempt < 3) {
      await sleep(2000 * 2 ** attempt);
      return request(url, init, attempt + 1);
    }
    if (!res.ok) throw new Error(`${init?.method || "GET"} ${url} -> ${res.status} ${await res.text()}`);
    return res.json();
  }

  return {
    async gql(query, variables = {}) {
      const json = await request("https://api.github.com/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });
      if (json.errors) throw new Error(JSON.stringify(json.errors));
      return json.data;
    },
    rest: (path) => request(`https://api.github.com${path}`),
  };
}
