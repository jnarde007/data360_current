const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminApiPage.tsx');
let code = fs.readFileSync(targetPath, 'utf8');

// Replace the entire PendingMtnChange type line cleanly
code = code.replace(
  /^type PendingMtnChange.*$/m,
  "type PendingMtnChange = { provider: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual'; label: string } | null;"
);

fs.writeFileSync(targetPath, code, 'utf8');
console.log('Fixed line 38 in AdminApiPage.tsx successfully!');
