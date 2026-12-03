// Type declarations for static image assets.
// React Native's asset registry represents each image as a number (the
// registered asset ID), so `require("./foo.png")` and
// `import foo from "./foo.png"` both resolve to `number` at runtime.

declare module "*.png" {
  const value: number;
  export default value;
}

declare module "*.jpg" {
  const value: number;
  export default value;
}

declare module "*.jpeg" {
  const value: number;
  export default value;
}

declare module "*.gif" {
  const value: number;
  export default value;
}

declare module "*.webp" {
  const value: number;
  export default value;
}

declare module "*.svg" {
  const value: number;
  export default value;
}

// Sounds bundled with the app (siren for "Ring victim's phone")
declare module "*.wav" {
  const value: number;
  export default value;
}
