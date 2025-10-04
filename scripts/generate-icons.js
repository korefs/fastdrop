const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const INPUT_PNG = 'assets/fastdrop.png';
const OUTPUT_DIR = 'build/icons';

// Icon sizes needed for different platforms
const ICON_SIZES = {
  // macOS sizes
  mac: [16, 32, 64, 128, 256, 512, 1024],
  // Windows sizes
  windows: [16, 24, 32, 48, 64, 96, 128, 256],
  // Linux sizes
  linux: [16, 32, 48, 64, 128, 256, 512]
};

function ensureDirectory(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function generatePngIcons() {
  console.log('Generating PNG icons...');
  
  const allSizes = new Set([
    ...ICON_SIZES.mac,
    ...ICON_SIZES.windows,
    ...ICON_SIZES.linux
  ]);

  for (const size of allSizes) {
    const outputPath = path.join(OUTPUT_DIR, `icon-${size}x${size}.png`);
    try {
      execSync(`sips -z ${size} ${size} "${INPUT_PNG}" --out "${outputPath}"`, { stdio: 'inherit' });
      console.log(`✓ Generated ${size}x${size} PNG`);
    } catch (error) {
      console.error(`✗ Failed to generate ${size}x${size} PNG:`, error.message);
    }
  }
}

function generateIcns() {
  console.log('Generating .icns file for macOS...');
  
  const icnsDir = path.join(OUTPUT_DIR, 'icon.iconset');
  ensureDirectory(icnsDir);

  // Generate required sizes for .icns
  const icnsSpec = [
    { size: 16, name: 'icon_16x16.png' },
    { size: 32, name: 'icon_16x16@2x.png' },
    { size: 32, name: 'icon_32x32.png' },
    { size: 64, name: 'icon_32x32@2x.png' },
    { size: 128, name: 'icon_128x128.png' },
    { size: 256, name: 'icon_128x128@2x.png' },
    { size: 256, name: 'icon_256x256.png' },
    { size: 512, name: 'icon_256x256@2x.png' },
    { size: 512, name: 'icon_512x512.png' },
    { size: 1024, name: 'icon_512x512@2x.png' }
  ];

  for (const spec of icnsSpec) {
    const outputPath = path.join(icnsDir, spec.name);
    try {
      execSync(`sips -z ${spec.size} ${spec.size} "${INPUT_PNG}" --out "${outputPath}"`, { stdio: 'inherit' });
    } catch (error) {
      console.error(`✗ Failed to generate ${spec.name}:`, error.message);
    }
  }

  // Convert iconset to icns
  try {
    execSync(`iconutil -c icns "${icnsDir}" -o "${path.join(OUTPUT_DIR, 'icon.icns')}"`, { stdio: 'inherit' });
    console.log('✓ Generated icon.icns');
    
    // Clean up iconset directory
    execSync(`rm -rf "${icnsDir}"`);
  } catch (error) {
    console.error('✗ Failed to generate .icns file:', error.message);
  }
}

function generateIco() {
  console.log('Generating .ico file for Windows...');
  
  // Check if ImageMagick is available
  try {
    execSync('which magick', { stdio: 'pipe' });
  } catch (error) {
    console.log('ImageMagick not found. Skipping .ico generation.');
    console.log('To generate .ico files, install ImageMagick: brew install imagemagick');
    return;
  }

  const icoSizes = ICON_SIZES.windows.slice(0, 6); // Use first 6 sizes for .ico
  const tempFiles = [];

  try {
    // Create temporary PNG files for .ico conversion
    for (const size of icoSizes) {
      const tempPath = path.join(OUTPUT_DIR, `temp-${size}.png`);
      execSync(`sips -z ${size} ${size} "${INPUT_PNG}" --out "${tempPath}"`, { stdio: 'pipe' });
      tempFiles.push(tempPath);
    }

    // Convert to .ico
    const icoPath = path.join(OUTPUT_DIR, 'icon.ico');
    execSync(`magick ${tempFiles.join(' ')} "${icoPath}"`, { stdio: 'inherit' });
    console.log('✓ Generated icon.ico');

    // Clean up temporary files
    tempFiles.forEach(file => {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    });
  } catch (error) {
    console.error('✗ Failed to generate .ico file:', error.message);
    
    // Clean up temporary files in case of error
    tempFiles.forEach(file => {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    });
  }
}

function main() {
  if (!fs.existsSync(INPUT_PNG)) {
    console.error(`Error: Input file ${INPUT_PNG} not found!`);
    process.exit(1);
  }

  ensureDirectory(OUTPUT_DIR);

  generatePngIcons();
  generateIcns();
  generateIco();

  console.log('\n✅ Icon generation complete!');
  console.log(`Icons saved to: ${OUTPUT_DIR}`);
}

if (require.main === module) {
  main();
}

module.exports = { main };