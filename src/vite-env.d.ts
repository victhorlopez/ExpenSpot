/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth client id (Web application) from Google Cloud Console. Unset = local-only build. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Deployment id of the comdirect relay Apps Script (API executable). Unset = no comdirect pull. */
  readonly VITE_COMDIRECT_SCRIPT_ID?: string;
}

/** True in `npm run dev` when GEMINI_API_KEY is set in .env.local (see vite.config.ts). */
declare const __GEMINI_DEV_PROXY__: boolean;

/** True in `npm run dev`: without Google sign-in, Enable Banking is simulated (see vite.config.ts). */
declare const __ENABLE_BANKING_SIMULATOR__: boolean;

/** True in `npm run dev:sheet`, which runs on an exported ExpenSpot.xlsx (see vite.config.ts). */
declare const __LOCAL_SHEET__: boolean;
