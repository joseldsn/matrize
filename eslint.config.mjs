import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // Links e router passam só pela vigia de src/lib/use-transicao-vigiada.ts.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ds/link-vigiado.tsx", "src/lib/use-transicao-vigiada.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/link",
              importNames: ["default"],
              message: "Use o LinkVigiado (@/components/ds/link-vigiado): sem a vigia, a navegação pode parar sem erro.",
            },
            {
              name: "next/navigation",
              importNames: ["useRouter"],
              message: "Use o useNavegar (@/lib/use-transicao-vigiada): sem a vigia, a navegação pode parar sem erro.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
