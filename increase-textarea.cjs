const fs = require('fs');

const files = [
  'src/pages/SupportPage.tsx',
  'src/pages/admin/AdminSupportPage.tsx'
];

files.forEach(filePath => {
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');

    // Upgrade textarea font size from 12px/13px to 15px
    content = content.replace(
      /text-xs sm:text-\[13px\]/g,
      'text-[15px]'
    );
    content = content.replace(
      /text-\[13px\]/g,
      'text-[15px]'
    );

    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ ${filePath} textarea upgraded to 15px!`);
  } else {
    console.warn(`⚠️ ${filePath} not found`);
  }
});
