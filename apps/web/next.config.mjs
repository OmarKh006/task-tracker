/** Forwards /api to the backend, so the browser only ever talks to one address. */
export default {
  rewrites: async () => [{ source: '/api/:path*', destination: 'http://api:3001/api/:path*' }],
};
