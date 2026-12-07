import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
  // `server-only` chỉ để chặn nhầm lẫn khi build; khi chạy test thì bỏ qua.
  resolve: { alias: { "server-only": fileURLToPath(new URL("./src/lib/__tests__/server-only-stub.ts", import.meta.url)) } },
});
