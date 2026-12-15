import process from 'node:process';

export function fail(message) {
  console.error(message);
  process.exit(2);
}
