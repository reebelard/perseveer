// Vite's worker imports: `import W from './x.worker?worker&inline'` gives a constructor (the worker is bundled inline)
declare module '*?worker&inline' { const W: { new (): Worker }; export default W; }
