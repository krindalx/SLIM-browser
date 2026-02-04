/**
 * Icon Generator Script
 * Converts SVG to PNG files for Electron app icons
 *
 * For ICO (Windows) and ICNS (macOS), use:
 * - ICO: https://icoconvert.com/ or https://convertico.com/
 * - ICNS: https://cloudconvert.com/png-to-icns (on macOS: iconutil -c icns icon.iconset)
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SVG_PATH = path.join(__dirname, '../../../LOGHI/frux-icon.svg');
const RESOURCES_DIR = path.join(__dirname, '../resources');

// Ensure resources directory exists
if (!fs.existsSync(RESOURCES_DIR)) {
  fs.mkdirSync(RESOURCES_DIR, { recursive: true });
}

async function generateIcons() {
  console.log('Generating icons from SVG...\n');

  const svgBuffer = fs.readFileSync(SVG_PATH);

  // Generate PNG at different sizes
  const sizes = [16, 32, 48, 64, 128, 256, 512, 1024];

  for (const size of sizes) {
    const pngPath = path.join(RESOURCES_DIR, `icon-${size}.png`);
    await sharp(svgBuffer)
      .resize(size, size)
      .png()
      .toFile(pngPath);
    console.log(`  Created: icon-${size}.png`);
  }

  // Save main icon.png (512x512 for Linux)
  const mainPngPath = path.join(RESOURCES_DIR, 'icon.png');
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(mainPngPath);
  console.log(`  Created: icon.png (512x512, for Linux)`);

  // Create iconset folder structure for macOS
  const iconsetDir = path.join(RESOURCES_DIR, 'icon.iconset');
  if (!fs.existsSync(iconsetDir)) {
    fs.mkdirSync(iconsetDir, { recursive: true });
  }

  const iconsetSizes = [
    { name: 'icon_16x16.png', size: 16 },
    { name: 'icon_16x16@2x.png', size: 32 },
    { name: 'icon_32x32.png', size: 32 },
    { name: 'icon_32x32@2x.png', size: 64 },
    { name: 'icon_128x128.png', size: 128 },
    { name: 'icon_128x128@2x.png', size: 256 },
    { name: 'icon_256x256.png', size: 256 },
    { name: 'icon_256x256@2x.png', size: 512 },
    { name: 'icon_512x512.png', size: 512 },
    { name: 'icon_512x512@2x.png', size: 1024 },
  ];

  for (const { name, size } of iconsetSizes) {
    await sharp(svgBuffer)
      .resize(size, size)
      .png()
      .toFile(path.join(iconsetDir, name));
  }
  console.log(`  Created: icon.iconset/ (for macOS iconutil)`);

  console.log('\n========================================');
  console.log('PNG generation complete!');
  console.log('========================================\n');

  console.log('NEXT STEPS:\n');

  console.log('1. WINDOWS (.ico):');
  console.log('   - Go to https://icoconvert.com/');
  console.log('   - Upload icon-256.png');
  console.log('   - Select sizes: 16, 32, 48, 64, 128, 256');
  console.log('   - Download and save as resources/icon.ico\n');

  console.log('2. macOS (.icns):');
  console.log('   Option A (on macOS):');
  console.log('   - Run: iconutil -c icns resources/icon.iconset');
  console.log('   Option B (online):');
  console.log('   - Go to https://cloudconvert.com/png-to-icns');
  console.log('   - Upload icon-1024.png');
  console.log('   - Download and save as resources/icon.icns\n');

  console.log('Files created in:', RESOURCES_DIR);
}

generateIcons().catch(console.error);
