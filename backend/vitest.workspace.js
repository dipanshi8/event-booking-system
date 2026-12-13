import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  {
    test: {
      name: 'unit',
      include: ['src/**/*.unit.test.js'],
      environment: 'node',
      hookTimeout: 600000,
      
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
      hookTimeout: 120000,
      env: {
        JWT_SECRET: 'test-secret-key-for-integration-tests',
      },
    },
  },
]);
