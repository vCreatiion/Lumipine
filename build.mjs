// Builds the Windows app into dist/Lumipine-win32-x64
import { packager } from '@electron/packager';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const electronVersion = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version;
const [out] = await packager({ dir:'app', name:'Lumipine', platform:'win32', arch:'x64', electronVersion, out:'dist', overwrite:true, asar:false, icon:'icon.ico' });
// only the English language files are needed
for (const f of readdirSync(join(out, 'locales'))) if (!f.startsWith('en')) rmSync(join(out, 'locales', f));
console.log('Built', out);
