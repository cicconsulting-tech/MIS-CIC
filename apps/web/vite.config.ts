import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname;

/** Meniru aturan di public/_redirects saat pengembangan lokal. */
function appRoutes(): Plugin {
  return {
    name: "cic-app-routes",
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (/^\/(app|portal)(\/|\?|$)/.test(request.url ?? "")) request.url = "/app.html";
        next();
      });
    },
  };
}

const pages = ["index.html", "app.html", "404.html"];

/**
 * Hanya berkas yang disebut langsung oleh HTML build ini yang disimpan setahun oleh browser; di
 * dalamnya sebagian besar ukuran unduhan. `_headers` tidak bisa membedakan 200 dan 404, jadi aturannya
 * ditulis per alamat: berkas yang tidak ada di versi yang sedang melayani tidak pernah cocok.
 * Potongan halaman lain memakai bawaan Cloudflare, supaya batas 100 aturan tidak terlampaui.
 */
function cacheRules(): Plugin {
  return {
    name: "cic-cache-rules",
    apply: "build",
    writeBundle({ dir }) {
      const out = dir ?? path.join(root, "dist");
      const files = new Set(
        pages.flatMap((page) =>
          [...readFileSync(path.join(out, page), "utf8").matchAll(/"(\/build\/[^"]+)"/g)].map(
            ([, file]) => file,
          ),
        ),
      );
      const rules = [...files].map(
        (file) => `${file}\n  Cache-Control: public, max-age=31536000, immutable\n`,
      );
      appendFileSync(path.join(out, "_headers"), `\n${rules.join("\n")}`);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), appRoutes(), cacheRules()],
  // `@/` menunjuk ke src/. Sama dengan `paths` di tsconfig.json dan alias di vitest.config.ts.
  resolve: { alias: [{ find: /^@\//, replacement: `${path.join(root, "src")}/` }] },
  build: {
    // Bukan `assets`: browser yang pernah membuka alamat lama bisa menyimpan 404-nya selama setahun.
    assetsDir: "build",
    rollupOptions: {
      input: {
        landing: path.join(root, "index.html"),
        app: path.join(root, "app.html"),
        notFound: path.join(root, "404.html"),
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:8787",
      "/auth": "http://localhost:8787",
    },
  },
});
