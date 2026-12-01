const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminFulfillmentQueuePage.tsx');
let content = fs.readFileSync(targetPath, 'utf8');

if (content.includes("value: {o.status === 'pending_confirmation'")) {
  content = content.replace("value: {o.status === 'pending_confirmation'", "value: o.status === 'pending_confirmation'");
  content = content.replace("<FulfillmentModeBadge mode={o.delivery_mode} />} },", "<FulfillmentModeBadge mode={o.delivery_mode} /> },");
  fs.writeFileSync(targetPath, content, 'utf8');
  console.log('Fixed syntax error in AdminFulfillmentQueuePage.tsx successfully!');
} else if (content.includes("value: {o.status")) {
  content = content.replace("value: {o.status", "value: o.status");
  content = content.replace(/<FulfillmentModeBadge mode=\{o\.delivery_mode\}\s*\/\>\s*\}\s*\},/, "<FulfillmentModeBadge mode={o.delivery_mode} /> },");
  fs.writeFileSync(targetPath, content, 'utf8');
  console.log('Fixed syntax error in AdminFulfillmentQueuePage.tsx successfully!');
} else {
  console.log('Pattern already fixed or not found.');
}
