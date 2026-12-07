// Lets tsc type `.astro` imports inside the package.
declare module '*.astro' {
  const component: (props: Record<string, unknown>) => unknown;
  export default component;
}
