const regular='b8150084e25734e6f31696c57ff009f5564efa09d295848b717d9e2328c0311d';
const light='d6b2e60fb81aa933aaf61564e41732a5ab2cdcaafffac5242ea72cbc1f9e2722';
export const browserFontAssets={
  '300':{path:'/font-300.ttf',sha256:light},
  '400':{path:'/font-400.ttf',sha256:regular},
  'font-bold':{path:'/assets/preview-sarabun-bold.ttf',sha256:'5d1fc1ee63ab861fb2022a212b5ff270848582bb9d9cba73b2d2aaabb16d0a18'},
  'font-italic':{path:'/assets/preview-sarabun-italic.ttf',sha256:'fb86138e0cf99786db40715a84df51508766371e2f1f2822faf22cba6563acc7'},
  'font-bold-italic':{path:'/assets/preview-sarabun-bold-italic.ttf',sha256:'a497ef98fad371e04bc64076b213da00c05a84881494ee36a4c61922c65ff7ef'},
};

export function browserFont(face){
  const legacy=Object.hasOwn(face,'id');
  const key=legacy?(face.id==='font-regular'?'400':face.id):face.weight===700?'font-bold':String(face.weight);
  const asset=Object.hasOwn(browserFontAssets,key)?browserFontAssets[key]:undefined;
  if(!asset||asset.sha256!==face.sha256)return;
  if(legacy){
    if(!['font-regular','font-bold','font-italic','font-bold-italic'].includes(face.id))return;
    return {...asset,key,id:face.id};
  }
  if(face.style!=='normal'||!face.releaseId||!face.faceId||![300,400,700].includes(face.weight))return;
  const {releaseId,faceId,weight,style,sha256}=face;
  return {...asset,key,id:'library-'+releaseId+'-'+faceId+'-'+sha256,selection:{releaseId,weight,style}};
}
