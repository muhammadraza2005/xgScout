import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F4EC",
        panel: "#EFECE2",
        card: "#FCFBF7",
        elevated: "#E6E1D3",
        line: {
          DEFAULT: "#DDD8C8",
          strong: "#C7C0AC",
        },
        ink: {
          DEFAULT: "#111311",
          secondary: "#3A3F3B",
          muted: "#666C66",
        },
        burnt: {
          DEFAULT: "#234730",
          mid: "#2E5B3E",
          dark: "#193322",
          subtle: "#E3ECE5",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
