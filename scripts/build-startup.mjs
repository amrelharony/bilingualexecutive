// Serve the same pinned boot dependencies on static mirrors and Vercel.
// Keep the upstream builds intact, including their embedded copyright notices.
import { readFileSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const assets = {
    '@supabase/supabase-js':['dist/umd/supabase.js'],
    'marked':['marked.min.js'],
    'dompurify':['dist/purify.min.js'],
    'gsap':['dist/gsap.min.js','dist/ScrollTrigger.min.js','dist/Flip.min.js'],
    '@alpinejs/collapse':['dist/cdn.min.js'],
    'alpinejs':['dist/cdn.min.js']
};
const html=readFileSync('index.html','utf8');
const notices=[];
for (const [pkg, files] of Object.entries(assets)) {
    const dir='node_modules/'+pkg;
    const {version,license}=JSON.parse(readFileSync(dir+'/package.json','utf8'));
    const base='dist/vendor/'+pkg+'@'+version;
    for (const file of files) {
        const dest=base+'/'+file;
        if (!html.includes('src="'+dest+'"')) throw Error('Missing or stale startup path in index.html: '+dest);
        mkdirSync(dirname(dest),{recursive:true});
        copyFileSync(dir+'/'+file,dest);
    }
    notices.push(pkg+' '+version+' · '+license+' · https://www.npmjs.com/package/'+pkg+'/v/'+version);
    for(const file of ['LICENSE','LICENSE.md','LICENSE-MPL']) {
        try { notices.push(readFileSync(dir+'/'+file,'utf8')); }
        catch(error) { if (error.code!=='ENOENT') throw error; }
    }
}
notices.push(readFileSync('scripts/alpine-LICENSE.txt','utf8'),readFileSync('node_modules/@vue/reactivity/LICENSE','utf8'));
writeFileSync('dist/vendor/NOTICES.txt',notices.map(n=>n.trim().replace(/[ \t]+$/gm,'')).join('\n\n')+'\n');
