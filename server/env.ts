export interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  SETUP_CODE?: string;
  BACKUP_TOKEN?: string;
  /** The app's address (https://…), sent to push services as the VAPID subject. Set in wrangler.toml [vars]. */
  APP_URL?: string;
}
