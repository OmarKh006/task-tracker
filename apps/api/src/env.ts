/** Reads a required setting and stops startup with a clear message if it is missing or too short. */
export function env(name: string, minLength = 1): string {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(`${name} must be set in .env (at least ${minLength} characters)`);
  }
  return value;
}
