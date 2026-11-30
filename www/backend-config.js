// Supabase browser configuration.
// Set these two public values after creating the project. The anon key is safe
// to expose in a browser only when the SQL policies below are installed.
export const SUPABASE_CONFIG = Object.freeze({
  url: window.TOAST_TOSS_SUPABASE_URL || '',
  anonKey: window.TOAST_TOSS_SUPABASE_ANON_KEY || '',
});
