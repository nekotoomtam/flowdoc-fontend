import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readdirSync,readFileSync,writeFileSync,copyFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const frontend=fileURLToPath(new URL('../',import.meta.url));
const output=join(frontend,'public/worker-engine');
const manifestFile=join(output,'manifest.json');
const artifacts=['core.mjs','flowdoc_text_engine.js','flowdoc_text_engine_bg.wasm','outlines.json'];
const notices='THIRD-PARTY-NOTICES.txt';
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const hashes=(root,files)=>Object.fromEntries(files.map(file=>[file,hash(join(root,file))]));
const fonts=['public/font-300.ttf','public/font-400.ttf','public/OFL.txt'];
if(process.argv[2]==='--check'){
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  for(const [name,digest] of Object.entries({...hashes(output,[...artifacts,notices]),...hashes(frontend,fonts)})){
    if((manifest.artifacts[name]??manifest.fonts[name])!==digest)throw Error('Preview asset hash mismatch: '+name);
  }
}else{
  const core=resolve(process.argv[2]??join(frontend,'../flowdoc-core'));
  mkdirSync(output,{recursive:true});
  const built=await build({entryPoints:[join(core,'src/browser/preview.ts')],absWorkingDir:core,
    outfile:join(output,'core.mjs'),bundle:true,platform:'browser',format:'esm',metafile:true,
    external:['node:*']});
  if(Object.values(built.metafile.outputs).some(file=>file.imports.length)){
    throw Error('Browser engine must be self-contained');
  }
  const temporary=mkdtempSync(join(tmpdir(),'flowdoc-preview-wasm-'));
  try{
    execFileSync('wasm-pack',['build',join(core,'native'),'--target','web','--release','--out-dir',temporary,
      '--no-pack','--no-opt','--','--locked'],{stdio:'inherit'});
    for(const name of artifacts.slice(1,3))copyFileSync(join(temporary,name),join(output,name));
  }finally{rmSync(temporary,{recursive:true,force:true});}
  const python=process.env.PYTHON??'python';
  const args=JSON.parse(execFileSync(python,['-c',`
import json
from fontTools.ttLib import TTFont
result=[]
for weight in (300,400):
    path=f'public/font-{weight}.ttf'
    with TTFont(path) as font:
        result.append([str(weight),path,list(range(len(font.getGlyphOrder())))])
print(json.dumps(result))
`],{cwd:frontend,encoding:'utf8'}));
  writeFileSync(join(output,'outlines.json'),execFileSync(python,['scripts/preview-glyph-paths.py'],{
    cwd:frontend,input:JSON.stringify(args),maxBuffer:8*1024*1024}));
  const metadata=JSON.parse(execFileSync('cargo',['metadata','--format-version','1','--locked','--offline',
    '--filter-platform','wasm32-unknown-unknown','--manifest-path',join(core,'native/Cargo.toml')],{encoding:'utf8',maxBuffer:16*1024*1024}));
  const noticesText=metadata.packages.filter(pkg=>pkg.source).map(pkg=>{
    const dir=dirname(pkg.manifest_path);
    const files=readdirSync(dir,{withFileTypes:true}).filter(item=>item.isFile()&&/^(license|licence|copying|notice)([-.]|$)/i.test(item.name))
      .map(item=>item.name).sort();
    if(files.length===0)throw Error('Missing third-party notice: '+pkg.name);
    return pkg.name+' '+pkg.version+' ('+pkg.license+')\n'+files.map(name=>
      name+'\n'+readFileSync(join(dir,name),'utf8').replaceAll('\r\n','\n').trimEnd()).join('\n\n');
  }).join('\n\n');
  writeFileSync(join(output,notices),noticesText+'\n');
  const sources=[...Object.keys(built.metafile.inputs),'native/Cargo.toml','native/Cargo.lock',
    'native/src/lib.rs','native/src/wasm_runtime.rs'].sort();
  const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:core,encoding:'utf8'}).trim();
  execFileSync('git',['diff','--quiet',commit,'--',...sources],{cwd:core});
  const sourceHashes=Object.fromEntries(sources.map(name=>[name,createHash('sha256')
    .update(readFileSync(join(core,name),'utf8').replaceAll('\r\n','\n')).digest('hex')]));
  writeFileSync(manifestFile,JSON.stringify({
    coreVersion:JSON.parse(readFileSync(join(core,'package.json'),'utf8')).version,
    coreCommit:commit,
    sources:sourceHashes,fonts:hashes(frontend,fonts),artifacts:hashes(output,[...artifacts,notices]),
  },null,2)+'\n');
}
