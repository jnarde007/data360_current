const fs = require('fs');
let content = fs.readFileSync('src/pages/LandingPage.tsx', 'utf8');
content = content.replace(/Delivery\s*?\s*Online/g, 'Delivery • Online');
content = content.replace(/©|\uFFFD|?/g, (m) => m === '?' ? '•' : m);
fs.writeFileSync('src/pages/LandingPage.tsx', content, 'utf8');
console.log('Fixed symbol!');
