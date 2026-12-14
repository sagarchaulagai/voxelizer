import ts from "typescript-eslint";
export default ts.config(
  { ignores: ["dist", "node_modules", ".research", "vendor"] },
  ...ts.configs.recommended,
);
