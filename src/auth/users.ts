export interface UserProfile {
  /** Slug used for folder names, storage state file, and the --user CLI flag. */
  key: string;
  /** Human-readable name shown in guide titles and console logs. */
  label: string;
  /** Short code shown as a role badge in manual guides, e.g. "SA". */
  badge: string;
  emailEnv: string;
  passwordEnv: string;
}

export const USER_PROFILES: UserProfile[] = [
  {
    key: 'super-admin',
    label: 'Super Admin',
    badge: 'SA',
    emailEnv: 'SUPERADMIN_EMAIL',
    passwordEnv: 'SUPERADMIN_PASSWORD',
  },
  {
    key: 'admin-ladang-bintaro',
    label: 'Admin Ladang Bintaro',
    badge: 'ALB',
    emailEnv: 'ADMIN_LADANG_BINTARO_EMAIL',
    passwordEnv: 'ADMIN_LADANG_BINTARO_PASSWORD',
  },
  {
    key: 'admin-ladang-mampang',
    label: 'Admin Ladang Mampang',
    badge: 'ALM',
    emailEnv: 'ADMIN_LADANG_MAMPANG_EMAIL',
    passwordEnv: 'ADMIN_LADANG_MAMPANG_PASSWORD',
  },
  {
    key: 'admin-produksi-bintaro',
    label: 'Admin Produksi Bintaro',
    badge: 'APB',
    emailEnv: 'ADMIN_PRODUKSI_BINTARO_EMAIL',
    passwordEnv: 'ADMIN_PRODUKSI_BINTARO_PASSWORD',
  },
];

export function credentialsFor(profile: UserProfile): { email: string; password: string } {
  return {
    email: process.env[profile.emailEnv] || '',
    password: process.env[profile.passwordEnv] || '',
  };
}

export function hasCredentials(profile: UserProfile): boolean {
  const { email, password } = credentialsFor(profile);
  return Boolean(email && password);
}
