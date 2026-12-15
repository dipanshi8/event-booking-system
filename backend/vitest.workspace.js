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
        // Use the system MongoDB binary (8.0) which is on D: drive.
        // The bundled binary download target is also on D:, but specifying the
        // system binary avoids any version-mismatch issues.
        MONGOMS_SYSTEM_BINARY: 'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
      },
    },
  },
]);
