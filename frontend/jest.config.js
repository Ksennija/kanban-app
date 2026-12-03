/** @type {import('jest').Config} */
export default {
  preset: "ts-jest/presets/default-esm",
  testEnvironment: "jsdom",
  extensionsToTreatAsEsm: [".ts", ".tsx"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      { useESM: true, tsconfig: "tsconfig.jest.json" },
    ],
  },
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.(js|tsx?)$": "$1",
    "\\.(css|less|scss)$": "<rootDir>/jest.styleMock.cjs",
    // Jest cannot load dnd-kit; use stand-ins (see jest.mocks/).
    "^@dnd-kit/react/sortable$": "<rootDir>/jest.mocks/dndKitSortable.cjs",
    "^@dnd-kit/react$": "<rootDir>/jest.mocks/dndKitReact.cjs",
  },
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  setupFiles: ["<rootDir>/jest.setup.cjs"],
};
