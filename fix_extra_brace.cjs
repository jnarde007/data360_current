const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminFulfillmentQueuePage.tsx');
let content = fs.readFileSync(targetPath, 'utf8');

if (content.includes(")} },")) {
  content = content.replace(")} },", ") },");
  fs.writeFileSync(targetPath, content, 'utf8');
  console.log('Fixed: Removed extra brace on line 532!');
} else {
  console.log('Pattern )} }, not found.');
}
