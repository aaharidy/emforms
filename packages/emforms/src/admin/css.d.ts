// CSS side-effect imports are handled by Vite in the site.
declare module '*.css';

// CSS text bundled as a string (tsdown `inlineCss`, Vite `?inline`).
declare module '*.css?inline' {
  const css: string;
  export default css;
}
