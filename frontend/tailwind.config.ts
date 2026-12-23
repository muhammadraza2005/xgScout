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
        canvas: "#F7F4EE",
        card: "#FDFBF7",
        panel: "#EFE9DF",
        elevated: "#E6DFD3",
        line: {
          DEFAULT: "rgba(31, 27, 22, 0.09)",
          strong: "rgba(31, 27, 22, 0.16)",
        },
        ink: {
          DEFAULT: "#1F1B16",
          secondary: "#5E554A",
          muted: "#7B7266",
        },
        ember: {
          DEFAULT: "#B84A1C",
          hover: "#9E3D15",
          subtle: "#F5EAE3",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(31, 27, 22, 0.04)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
