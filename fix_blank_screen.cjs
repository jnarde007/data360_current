const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminApiPage.tsx');
let code = fs.readFileSync(targetPath, 'utf8');

// 1. Ensure powerconnectProduct and powerghTier are both declared in useState
if (!code.includes('const [powerconnectProduct, setPowerconnectProduct]')) {
  if (code.includes('const [powerghTier, setPowerghTier] = useState')) {
    code = code.replace(
      /const \[powerghTier, setPowerghTier\] = useState\([^)]*\);/,
      "const [powerghTier, setPowerghTier] = useState('mtn1');\n  const [powerconnectProduct, setPowerconnectProduct] = useState('mtn2');"
    );
  } else {
    code = code.replace(
      "const [mtnBundleType, setMtnBundleType] = useState('mtnup2u');",
      "const [mtnBundleType, setMtnBundleType] = useState('mtnup2u');\n  const [powerghTier, setPowerghTier] = useState('mtn1');\n  const [powerconnectProduct, setPowerconnectProduct] = useState('mtn2');"
    );
  }
}

// 2. Sync powerconnect_product and powergh_service_tier in loadMtnManagement
const loadSyncTarget = "setMtnBundleType(state.iget_bundle_type || 'mtnup2u');";
if (code.includes(loadSyncTarget)) {
  code = code.replace(
    loadSyncTarget,
    "setMtnBundleType(state.iget_bundle_type || 'mtnup2u');\n      if (state.powergh_service_tier) setPowerghTier(state.powergh_service_tier);\n      if (state.powerconnect_product) setPowerconnectProduct(state.powerconnect_product);"
  );
}

fs.writeFileSync(targetPath, code, 'utf8');
console.log('Fixed missing state variable in AdminApiPage.tsx successfully!');
