import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  distDir: "dist",
  // Route contracts and canonical URLs are normalized to a trailing slash by
  // the engine, so the exported file layout has to match them exactly.
  trailingSlash: true,
  turbopack: {
    root: process.cwd(),
    // The transcription engine (transformers.js) imports onnxruntime-web's
    // WebGPU build, whose embedded WebAssembly module is 26.8 MB — over the
    // 25 MB a single static asset may hold on Cloudflare. The recorder
    // transcribes on the WASM backend ("device: wasm"), so the WebGPU build
    // is not needed: the plain WASM runtime is used instead, and its module
    // stays inside the limit.
    resolveAlias: {
      "onnxruntime-web/webgpu": "onnxruntime-web/wasm",
    },
  },
  experimental: {
    cpus: 2,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
