import JSZip from 'jszip';
import type { CreationType, VirtualFiles } from '@/types';
import { ENGINE_HELPERS_SOURCE } from '@/utils/engineHelpersTemplate';
import {
  bundleVirtualFiles,
  normalizeVirtualPath,
  sanitizeHtmlPreview,
  sanitizeVirtualFiles,
  stripStyleTagsFromCss,
} from '@/utils/virtualBundler';

function detectZipDependencies(allSource: string): {
  dependencies: Record<string, string>;
  hasThree: boolean;
} {
  const deps: Record<string, string> = {
    react: '^18.3.1',
    'react-dom': '^18.3.1',
    'lucide-react': '^0.546.0',
  };

  if (/from\s+['"]framer-motion['"]/.test(allSource)) deps['framer-motion'] = '^11.15.0';
  if (/from\s+['"]recharts['"]/.test(allSource)) deps.recharts = '^2.15.0';
  if (/from\s+['"]zustand['"]/.test(allSource)) deps.zustand = '^5.0.0';
  if (/from\s+['"]@tanstack\/react-table['"]/.test(allSource)) {
    deps['@tanstack/react-table'] = '^8.20.5';
  }
  if (/from\s+['"]date-fns['"]/.test(allSource)) deps['date-fns'] = '^4.1.0';
  if (/from\s+['"]canvas-confetti['"]/.test(allSource)) deps['canvas-confetti'] = '^1.9.3';
  const hasThree = /from\s+['"]three(?:\/|['"])/.test(allSource) || /\bTHREE\./.test(allSource);
  if (hasThree) deps.three = '^0.169.0';
  if (/from\s+['"]three-stdlib['"]/.test(allSource)) deps['three-stdlib'] = '^2.35.0';
  if (/from\s+['"]@dimforge\/rapier3d-compat['"]/.test(allSource)) {
    deps['@dimforge/rapier3d-compat'] = '^0.14.0';
  }
  if (/from\s+['"]howler['"]/.test(allSource)) deps.howler = '^2.2.4';
  if (/from\s+['"]phaser['"]/.test(allSource)) deps.phaser = '^3.80.1';
  if (/from\s+['"]peerjs['"]/.test(allSource)) deps.peerjs = '^1.5.4';
  if (/from\s+['"]chart\.js(?:\/|['"])/.test(allSource)) deps['chart.js'] = '^4.4.7';

  return { dependencies: deps, hasThree };
}

export async function buildProjectZipBlob(
  files: VirtualFiles | undefined,
  bundledHtml: string,
  creationType: CreationType,
  projectName: string
): Promise<Blob> {
  const zip = new JSZip();
  const cleanFiles =
    files && Object.keys(files).length > 0
      ? sanitizeVirtualFiles(files, creationType)
      : bundledHtml
      ? { 'index.html': sanitizeHtmlPreview(bundledHtml) }
      : {};

  const entries = Object.entries(cleanFiles)
    .map(([rawPath, content]) => [normalizeVirtualPath(rawPath), content] as const)
    .filter(([p]) => Boolean(p));

  const codeEntries = entries.filter(([p]) => /\.(tsx?|jsx?)$/i.test(p));

  // Pure single-file HTML project
  if (codeEntries.length === 0) {
    const htmlContent =
      entries.find(([p]) => /^index\.html?$/i.test(p))?.[1] ||
      sanitizeHtmlPreview(bundledHtml) ||
      '<!DOCTYPE html><html><body></body></html>';
    const cssEntries = entries.filter(([p]) => /\.css$/i.test(p));
    const standalone =
      bundledHtml && bundledHtml.trim() ? sanitizeHtmlPreview(bundledHtml) : htmlContent;

    zip.file('index.html', standalone);
    for (const [path, content] of cssEntries) {
      zip.file(`src/${path.replace(/^src\//i, '')}`, stripStyleTagsFromCss(content));
    }
    zip.file(
      'package.json',
      JSON.stringify(
        {
          name: projectName,
          private: true,
          version: '1.0.0',
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'vite build',
            preview: 'vite preview',
          },
          devDependencies: {
            vite: '^6.0.0',
          },
        },
        null,
        2
      )
    );
    return await zip.generateAsync({ type: 'blob' });
  }

  // Multi-file React + TypeScript + Vite project
  const srcFolder = zip.folder('src')!;
  const cssImports: string[] = [];
  let combinedSource = '';
  let hasMainEntry = false;

  for (const [cleanPath, content] of entries) {
    if (/^index\.html?$/i.test(cleanPath)) continue;
    const relSrcPath = cleanPath.replace(/^src\//i, '');
    if (/^(main|index)\.(tsx?|jsx?)$/i.test(relSrcPath)) {
      hasMainEntry = true;
    }

    if (/\.css$/i.test(relSrcPath)) {
      const cleanCss = stripStyleTagsFromCss(content);
      srcFolder.file(relSrcPath, cleanCss);
      cssImports.push(`import './${relSrcPath}';`);
    } else {
      const rewritten = /\.(tsx?|jsx?)$/i.test(relSrcPath)
        ? content.replace(/(['"])@\//g, () => {
            const depth = Math.max(0, relSrcPath.split('/').length - 1);
            return depth === 0 ? '$1./' : `$1${'../'.repeat(depth)}`;
          })
        : content;
      srcFolder.file(relSrcPath, rewritten);
      combinedSource += '\n' + rewritten;
    }
  }

  const hasEngineHelpersFile = entries.some(([p]) =>
    /^(?:src\/)?engineHelpers\.(tsx?|jsx?)$/i.test(p)
  );
  if (
    !hasEngineHelpersFile &&
    (creationType === 'game' || /engineHelpers/i.test(combinedSource))
  ) {
    srcFolder.file('engineHelpers.ts', ENGINE_HELPERS_SOURCE);
  }

  if (cssImports.length === 0) {
    const defaultCss =
      creationType === 'game'
        ? 'html, body, #root, #game-container, canvas { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; display: block; background: #0f172a; }\n'
        : 'html, body, #root { margin: 0; padding: 0; width: 100%; min-height: 100%; background: #f8fafc; }\n';
    srcFolder.file('styles.css', defaultCss);
    cssImports.push("import './styles.css';");
  }

  if (!hasMainEntry) {
    srcFolder.file(
      'main.tsx',
      `import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
${cssImports.join('\n')}
import * as AppModule from './App';

const ResolvedAppModule = AppModule as Record<string, unknown>;
const RootApp = (ResolvedAppModule.default || ResolvedAppModule.App) as React.ComponentType;

const rootElement = document.getElementById('root');
if (rootElement && RootApp) {
  createRoot(rootElement).render(
    <StrictMode>
      <RootApp />
    </StrictMode>
  );
}
`
    );
  }

  const { dependencies, hasThree } = detectZipDependencies(combinedSource);

  zip.file(
    'package.json',
    JSON.stringify(
      {
        name: projectName,
        private: true,
        version: '1.0.0',
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'tsc --noEmit && vite build',
          preview: 'vite preview',
        },
        dependencies,
        devDependencies: {
          '@types/react': '^18.3.12',
          '@types/react-dom': '^18.3.1',
          ...(hasThree ? { '@types/three': '^0.169.0' } : {}),
          '@vitejs/plugin-react': '^4.3.4',
          typescript: '^5.6.3',
          vite: '^6.0.0',
        },
      },
      null,
      2
    )
  );

  zip.file(
    'index.html',
    `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName}</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body style="margin:0;padding:0;background:${creationType === 'game' ? '#0f172a' : '#f8fafc'};">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
  );

  zip.file(
    'vite.config.ts',
    `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`
  );

  zip.file(
    'tsconfig.json',
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2020',
          useDefineForClassFields: true,
          lib: ['ES2020', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          skipLibCheck: true,
          moduleResolution: 'bundler',
          allowImportingTsExtensions: true,
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: 'react-jsx',
          strict: false,
        },
        include: ['src'],
      },
      null,
      2
    )
  );

  // Also include standalone playable bundle if needed
  void bundleVirtualFiles;

  return await zip.generateAsync({ type: 'blob' });
}
