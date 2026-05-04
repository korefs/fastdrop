#!/usr/bin/env node

const { execSync } = require('child_process');
const { version } = require('../package.json');

const tag = `v${version}`;

try {
  // Check if tag already exists
  try {
    execSync(`git rev-parse ${tag}`, { stdio: 'ignore' });
    console.log(`Tag ${tag} already exists, skipping tag creation`);
    process.exit(0);
  } catch {
    // Tag doesn't exist, create it
  }

  // Create and push tag
  console.log(`Creating tag ${tag}...`);
  execSync(`git tag -a ${tag} -m "Release ${version}"`, { stdio: 'inherit' });

  console.log(`Pushing tag ${tag}...`);
  execSync(`git push origin ${tag}`, { stdio: 'inherit' });

  console.log(`✓ Tag ${tag} created and pushed successfully`);
} catch (error) {
  console.error(`Failed to create tag: ${error.message}`);
  process.exit(1);
}
