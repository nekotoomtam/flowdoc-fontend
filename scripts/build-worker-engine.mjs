import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readdirSync,readFileSync,writeFileSync,copyFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {browserFontAssets} from './preview-worker-fonts.mjs';

const frontend=fileURLToPath(new URL('../',import.meta.url));
const output=join(frontend,'public/worker-engine');
const manifestFile=join(output,'manifest.json');
const outlineFiles=Object.keys(browserFontAssets).map(key=>'outlines-'+key+'.json');
const artifacts=['core.mjs','flowdoc_text_engine.js','flowdoc_text_engine_bg.wasm',...outlineFiles];
const notices='THIRD-PARTY-NOTICES.txt';
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const hashes=(root,files)=>Object.fromEntries(files.map(file=>[file,hash(join(root,file))]));
const fonts=[...Object.values(browserFontAssets).map(asset=>'public'+asset.path),'public/OFL.txt','public/worker-engine/SARABUN-OFL.txt'];
for(const {path,sha256} of Object.values(browserFontAssets)){
  if(hash(join(frontend,'public'+path))!==sha256)throw Error('Preview font hash mismatch: '+path);
}
function buildOutlines(){
  const python=process.env.PYTHON??'python';
  const args=execFileSync(python,['-c',`
import json, sys
from fontTools.ttLib import TTFont
result=[]
for key, asset in json.load(sys.stdin).items():
    path='public'+asset['path']
    with TTFont(path) as font:
        result.append([key,path,list(range(len(font.getGlyphOrder())))])
print(json.dumps(result))
`],{cwd:frontend,input:JSON.stringify(browserFontAssets),encoding:'utf8'});
  const outlines=JSON.parse(execFileSync(python,['scripts/preview-glyph-paths.py'],{
    cwd:frontend,input:args,maxBuffer:8*1024*1024}));
  for(const key of Object.keys(browserFontAssets)){
    writeFileSync(join(output,'outlines-'+key+'.json'),JSON.stringify(outlines[key]));
  }
}
function verifyBundle(){
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  for(const [name,digest] of Object.entries({...hashes(output,[...artifacts,notices]),...hashes(frontend,fonts)})){
    if((manifest.artifacts[name]??manifest.fonts[name])!==digest)throw Error('Preview asset hash mismatch: '+name);
  }
  return manifest;
}
if(process.argv[2]==='--check'){
  verifyBundle();
}else if(process.argv[2]==='--outlines-only'){
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  buildOutlines();
  delete manifest.artifacts['outlines.json'];
  Object.assign(manifest.artifacts,hashes(output,outlineFiles));
  manifest.fonts=hashes(frontend,fonts);
  writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n');
}else{
  // A TypeScript-only update must use exactly the already verified native
  // sources, font assets, outlines and WASM. Keep the full build as default.
  const prior=process.argv[2]==='--typescript-only'?verifyBundle():undefined;
  const core=resolve(process.argv[prior?3:2]??join(frontend,'../flowdoc-core'));
  mkdirSync(output,{recursive:true});
  const built=await build({entryPoints:[join(core,'src/browser/preview.ts')],absWorkingDir:core,
    outfile:join(output,'core.mjs'),bundle:true,platform:'browser',format:'esm',metafile:true,write:false,
    external:['node:*']});
  if(Object.values(built.metafile.outputs).some(file=>file.imports.length)){
    throw Error('Browser engine must be self-contained');
  }
  const sources=[...Object.keys(built.metafile.inputs),'native/Cargo.toml','native/Cargo.lock',
    'native/src/lib.rs','native/src/wasm_runtime.rs'].sort();
  const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:core,encoding:'utf8'}).trim();
  execFileSync('git',['diff','--quiet',commit,'--',...sources],{cwd:core});
  const sourceHashes=Object.fromEntries(sources.map(name=>[name,createHash('sha256')
    .update(readFileSync(join(core,name),'utf8').replaceAll('\r\n','\n')).digest('hex')]));
  const coreVersion=JSON.parse(readFileSync(join(core,'package.json'),'utf8')).version;
  if(prior){
    if(prior.coreVersion!==coreVersion)throw Error('Core version changed. Full build required.');
    for(const [name,digest] of Object.entries(sourceHashes)){
      if(name.startsWith('native/')&&prior.sources[name]!==digest)throw Error('Native input changed. Full build required: '+name);
    }
  }else{
    const temporary=mkdtempSync(join(tmpdir(),'flowdoc-preview-wasm-'));
    try{
      execFileSync('wasm-pack',['build',join(core,'native'),'--target','web','--release','--out-dir',temporary,
        '--no-pack','--no-opt','--','--locked'],{stdio:'inherit'});
      for(const name of artifacts.slice(1,3))copyFileSync(join(temporary,name),join(output,name));
    }finally{rmSync(temporary,{recursive:true,force:true});}
    buildOutlines();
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
  }
  writeFileSync(join(output,'core.mjs'),built.outputFiles[0].contents);
  writeFileSync(manifestFile,JSON.stringify({
    coreVersion,
    coreCommit:commit,
    sources:sourceHashes,fonts:hashes(frontend,fonts),artifacts:hashes(output,[...artifacts,notices]),
  },null,2)+'\n');
}
