import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const {version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      {
        name: 'app-version',
        transformIndexHtml(html) {
          return html.replaceAll('__APP_VERSION__', version);
        },
        closeBundle() {
          const swPath = path.resolve(__dirname, 'dist/sw.js');
          if (existsSync(swPath)) {
            let swContent = readFileSync(swPath, 'utf8');
            swContent = swContent.replaceAll('__APP_VERSION__', version);
            writeFileSync(swPath, swContent);
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server:
      process.env.DISABLE_HMR === 'true'
        ? {
            hmr: false,
            watch: null,
          }
        : {},
  };
});
