import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  { ignores: [".next/**", "node_modules/**", "drizzle/**", "public/**", "e2e/**", "test-results/**", "playwright-report/**"] },
  { files: ["**/*.{ts,tsx,mts}"], languageOptions: { parser: tseslint.parser } },
  reactHooks.configs.flat.recommended,
  { rules: { "react-hooks/exhaustive-deps": "error" } },
  // three's objects (materials, uniforms, positions in useFrame) are changed in place by design.
  { files: ["app/_world/walk/**"], rules: { "react-hooks/immutability": "off" } },
];
