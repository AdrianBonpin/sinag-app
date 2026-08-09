/**
 * Icon Generation Script
 *
 * Generates all required icon assets from the single SVG source
 * at assets/sinag.icon/Assets/sinag-v2.svg
 *
 * Usage: bun run scripts/generate-icons.ts
 */

import sharp from 'sharp';
import { readFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';

const ASSETS_DIR = join(__dirname, '..', 'assets', 'images');
const SVG_PATH = join(__dirname, '..', 'assets', 'sinag.icon', 'Assets', 'sinag-v2.svg');

// Icon specifications derived from the spec
const ICONS = [
  { name: 'icon.png', size: 1024, description: 'iOS App icon (1024x1024)' },
  { name: 'splash-icon.png', size: 1024, description: 'Splash icon (1024x1024 foreground)' },
  { name: 'android-icon-foreground.png', size: 432, description: 'Android adaptive icon foreground' },
  { name: 'android-icon-background.png', size: 432, description: 'Android adaptive icon background (solid)' },
  { name: 'android-icon-monochrome.png', size: 432, description: 'Android monochrome icon' },
  { name: 'favicon.png', size: 48, description: 'Web favicon' },
] as const;

// Color constants from icon.json
const BG_COLOR = '#E6F4FE'; // Matches app.json splash background

async function generateIcon(
  svgBuffer: Buffer,
  outputPath: string,
  size: number,
  type: 'foreground' | 'background' | 'monochrome' | 'full' | 'splash',
): Promise<void> {
  if (!existsSync(dirname(outputPath))) {
    mkdirSync(dirname(outputPath), { recursive: true });
  }

  let pipeline = sharp(svgBuffer);

  switch (type) {
    case 'foreground': {
      // Render SVG centered with ~65% fill on a transparent background
      const iconSize = Math.round(size * 0.65);
      pipeline = pipeline
        .resize(iconSize, iconSize, { fit: 'contain' })
        .extend({
          top: Math.round((size - iconSize) / 2),
          bottom: Math.round((size - iconSize) / 2),
          left: Math.round((size - iconSize) / 2),
          right: Math.round((size - iconSize) / 2),
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        });
      break;
    }
    case 'background': {
      // Solid background color
      pipeline = sharp({
        create: {
          width: size,
          height: size,
          channels: 4,
          background: BG_COLOR,
        },
      });
      break;
    }
    case 'monochrome': {
      // Render SVG in solid white for Android monochrome
      const monochromeSize = Math.round(size * 0.65);
      pipeline = pipeline
        .resize(monochromeSize, monochromeSize, { fit: 'contain' })
        .flatten({ background: '#FFFFFF' })
        .extend({
          top: Math.round((size - monochromeSize) / 2),
          bottom: Math.round((size - monochromeSize) / 2),
          left: Math.round((size - monochromeSize) / 2),
          right: Math.round((size - monochromeSize) / 2),
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        });
      break;
    }
    case 'splash': {
      // Foreground centered at 53% scale (matching sinag.icon's scale of 0.53)
      // with splash background color, to match Xcode rendering
      const splashIconSize = Math.round(size * 0.53);
      pipeline = pipeline
        .resize(splashIconSize, splashIconSize, { fit: 'contain' })
        .extend({
          top: Math.round((size - splashIconSize) / 2),
          bottom: Math.round((size - splashIconSize) / 2),
          left: Math.round((size - splashIconSize) / 2),
          right: Math.round((size - splashIconSize) / 2),
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        });
      break;
    }
    case 'full':
    default: {
      // Full icon at specified size, transparent background
      const fullIconSize = Math.round(size * 0.75);
      pipeline = pipeline
        .resize(fullIconSize, fullIconSize, { fit: 'contain' })
        .extend({
          top: Math.round((size - fullIconSize) / 2),
          bottom: Math.round((size - fullIconSize) / 2),
          left: Math.round((size - fullIconSize) / 2),
          right: Math.round((size - fullIconSize) / 2),
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        });
      break;
    }
  }

  await pipeline.png().toFile(outputPath);
  console.log(`  ✓ ${outputPath} (${size}x${size})`);
}

async function main(): Promise<void> {
  console.log('🔄 Generating Sinag icon assets...\n');

  if (!existsSync(SVG_PATH)) {
    console.error(`✗ SVG source not found: ${SVG_PATH}`);
    process.exit(1);
  }

  const svgBuffer = readFileSync(SVG_PATH);

  // Generate each icon
  for (const icon of ICONS) {
    const outputPath = join(ASSETS_DIR, icon.name);

    let type: 'foreground' | 'background' | 'monochrome' | 'full' | 'splash';
    if (icon.name.includes('foreground')) type = 'foreground';
    else if (icon.name.includes('background')) type = 'background';
    else if (icon.name.includes('monochrome')) type = 'monochrome';
    else if (icon.name.includes('splash')) type = 'splash';
    else type = 'full';

    console.log(`Generating ${icon.description}...`);
    await generateIcon(svgBuffer, outputPath, icon.size, type);
  }

  console.log('\n✅ All icons generated!');
}

main().catch(console.error);