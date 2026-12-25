// build.mjs loads .css files as text, so the content script can adopt them in a shadow root.
declare module '*.css' {
  const text: string;
  export default text;
}
