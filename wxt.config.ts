import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Public half of the signing key. It pins the extension ID to
// amjmhcaiakfpnpkepokelbdegdhcecoj, which the Google OAuth client is bound to.
// Changing it changes the ID and breaks Google sign-in.
const EXTENSION_PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAssSat6Q1p/UD4FTKJRvjenz7Txp6yvKzrlpw9Am7sMzvKerxOUSzzzMl8n6N4fxZhyCg7vlPJG/mFvk8RVdi1s9c+f54U25STeYRVbWB/3JfN/WbhEH0zkgoIJJSyS1in5T3Zn3WX3OpD1JKRpGZNbrp0r36ixtCitjSSzK7LxmOaFqqZA2jtKjoT9RqnXKN5BOWMnMbO9k3l4NW4uJ+w8pugnoHiCNuuzWi9ZXyPqf5K6E4N4iuY6ED/kAUfZ4Tdu6l3zaDFyQi73tpXw3nIM0e7CVT9oPVrSsXD/djloWpu+QVE7Wy3rf77VTyXcPw7aN9jjMojVmeftDRP2I23QIDAQAB';

// Not a secret: "Chrome Extension" OAuth clients have no client secret.
const GOOGLE_OAUTH_CLIENT_ID =
  '618682907794-84t2toj004a2kb3l0153dlmr1b8cjvu7.apps.googleusercontent.com';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  // Explicit imports only, so ESLint can see (and enforce) layer boundaries.
  imports: false,
  // Don't launch a throwaway browser profile: Google sign-in needs your own
  // signed-in Chrome profile. Load the build there instead (see README).
  webExt: { disabled: true },
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Winnow',
    description: 'Suggests which Gmail messages to trash, archive or label.',
    key: EXTENSION_PUBLIC_KEY,
    permissions: ['identity', 'sidePanel'],
    host_permissions: ['https://gmail.googleapis.com/*'],
    oauth2: {
      client_id: GOOGLE_OAUTH_CLIENT_ID,
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
    },
    action: {
      default_title: 'Open Winnow',
      default_icon: { 16: 'icon/16.png', 32: 'icon/32.png' },
    },
  },
});
