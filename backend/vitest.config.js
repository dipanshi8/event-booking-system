import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.unit.test.js'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'property',
          include: ['src/**/*.property.test.js'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/**/*.integration.test.js'],
          environment: 'node',
        },
      },
    ],
  },
});
