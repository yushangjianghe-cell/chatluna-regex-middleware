const fs = require('fs');
const path = require('path');

// 复制 dist 目录到 node_modules
const srcDir = path.join(__dirname, '..', 'dist');
const destDir = path.join(__dirname, '..', '..', '..', 'node_modules', 'koishi-plugin-chatluna-regex-middleware', 'dist');

if (fs.existsSync(srcDir)) {
  // 确保目标目录存在
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  
  // 复制文件
  const files = fs.readdirSync(srcDir);
  for (const file of files) {
    const srcFile = path.join(srcDir, file);
    const destFile = path.join(destDir, file);
    fs.copyFileSync(srcFile, destFile);
    console.log(`Copied: ${file}`);
  }
  console.log('Dist files copied successfully!');
} else {
  console.error('Source dist directory not found!');
}
