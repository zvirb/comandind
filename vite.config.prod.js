import { defineConfig } from 'vite';
import path from 'path';
import { docsSite } from './scripts/docs-site/plugin.js';

export default defineConfig({
  root: '.',
  base: '/',
  mode: 'production',
  
  plugins: [docsSite(import.meta.dirname)],
  
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@core': path.resolve(import.meta.dirname, './src/core'),
      '@rendering': path.resolve(import.meta.dirname, './src/rendering'),
      '@gameplay': path.resolve(import.meta.dirname, './src/gameplay'),
      '@assets': path.resolve(import.meta.dirname, './public/assets'),
      '@utils': path.resolve(import.meta.dirname, './src/utils'),
      '@ecs': path.resolve(import.meta.dirname, './src/ecs'),
      '@pathfinding': path.resolve(import.meta.dirname, './src/pathfinding')
    },
    extensions: ['.js', '.mjs', '.ts', '.json']
  },
  
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false, // Disable sourcemaps in production
    // Console calls stay: src/utils/logger.js decides what is printed, and
    // ?debug=1 and real errors must work in production too
    minify: 'oxc',
    
    // Aggressive optimization for production
    target: ['es2022', 'chrome89', 'firefox89', 'safari15'],
    reportCompressedSize: true,
    cssCodeSplit: true,
    chunkSizeWarningLimit: 2000,
    
    rolldownOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html')
      },
      output: {
        // Keep class names: the ECS finds components by constructor.name
        keepNames: true,
        // Production chunking strategy
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (id.includes('pixi.js')) return 'vendor-pixi';
            if (id.includes('@tensorflow/tfjs')) return 'vendor-ml';
            return 'vendor';
          }
          
          if (id.includes('/src/core/')) return 'game-core';
          if (id.includes('/src/ecs/')) return 'game-ecs';
          if (id.includes('/src/rendering/')) return 'game-rendering';
          if (id.includes('/src/pathfinding/')) return 'game-pathfinding';
          if (id.includes('/src/utils/')) return 'game-utils';
        },
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: 'assets/[ext]/[name]-[hash].[ext]'
      }
    }
  },
  
  // Production environment variables
  define: {
    'process.env.NODE_ENV': '"production"',
    '__DEV__': 'false',
    '__PROD__': 'true',
    'process.platform': '"browser"',
    'process.version': '"browser"'
  },
  
  // Production logging
  logLevel: 'warn',
  clearScreen: false
});