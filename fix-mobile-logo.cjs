const fs = require('fs');
const file = 'src/pages/LandingPage.tsx';

let content = fs.readFileSync(file, 'utf8');

// Modern responsive centerpiece:
// Mobile (< 640px): Centered logo cleanly above DATA360 (no crowding, no pixelated ring)
// Desktop (>= 640px): Side-by-side with the heading
const replacement = `{/* Logo + Brand Name Centerpiece */}
          <motion.div
            variants={fadeUp}
            className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4 mb-3"
          >
            <img
              src={logo}
              alt="DATA360"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover shadow-sm flex-shrink-0"
            />
            <h1 className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight leading-none text-foreground flex items-center justify-center">
              <span>DATA</span>
              <span className="text-primary ml-0.5">360</span>
            </h1>
          </motion.div>`;

let replaced = false;

// 1. Primary check: matching the comment & block
const pattern1 = /\{\/\* Logo \+ Brand Name Centerpiece \*\/\}[\s\S]*?<\/motion\.div>/;
if (pattern1.test(content)) {
  content = content.replace(pattern1, replacement);
  replaced = true;
} else {
  // 2. Fallback check: matching the img tag and its parent wrapper
  const pattern2 = /<motion\.div variants=\{fadeUp\} className="flex items-center justify-center gap-[^"]*?">[\s\S]*?<img[\s\S]*?alt="DATA360"[\s\S]*?<\/motion\.div>/;
  if (pattern2.test(content)) {
    content = content.replace(pattern2, replacement);
    replaced = true;
  }
}

if (replaced) {
  fs.writeFileSync(file, content, 'utf8');
  console.log('Successfully updated hero logo for clean mobile layout!');
} else {
  console.log('Could not find the logo block. Please check LandingPage.tsx.');
}
