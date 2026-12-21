// The Add panel's options are also the source for the on-paper chooser.
export function columnPreset(value:string){
  const weights=value.split(',').map(Number);
  const total=weights.reduce((a,b)=>a+b,0);
  const labels=weights.map((w,i)=>weights.length===3?'⅓':
    (weights.length===2?(i===0?'ซ้าย ':'ขวา '):'')+Math.round(100*w/total)+'%');
  return {weights,labels};
}

export function columnDiagram(preset:ReturnType<typeof columnPreset>,large=false){
  const bar=document.createElement('span');
  bar.className=large?'column-diagram wide':'column-diagram';
  bar.setAttribute('aria-hidden','true');
  bar.style.gridTemplateColumns=preset.weights.map(w=>w+'fr').join(' ');
  for(const label of preset.labels){
    const part=document.createElement('span');
    if(large)part.textContent=label;
    bar.append(part);
  }
  return bar;
}

export function columnChoices(select:HTMLSelectElement,place:(weights:number[])=>void){
  const group=document.createElement('div');
  group.className='paper-column-choices';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','เพิ่มคอลัมน์');
  const heading=document.createElement('div');
  heading.className='column-summary';
  const title=document.createElement('b');
  title.textContent='คอลัมน์';
  const choices=document.createElement('div');
  choices.className='paper-choice-row';
  group.append(heading,choices);
  let active:HTMLButtonElement|undefined;
  function preview(button:HTMLButtonElement,preset:ReturnType<typeof columnPreset>){
    if(active===button)return;
    active?.removeAttribute('data-preview');
    active=button;
    active.setAttribute('data-preview','');
    heading.replaceChildren(title,columnDiagram(preset,true));
  }
  for(const option of Array.from(select.options)){
    const preset=columnPreset(option.value);
    const button=document.createElement('button');
    button.type='button';
    button.value=option.value;
    const caption=option.dataset.caption!;
    button.setAttribute('aria-label',caption+' · '+option.text);
    button.append(columnDiagram(preset),caption);
    button.onpointerenter=button.onfocus=()=>preview(button,preset);
    button.onclick=()=>place(preset.weights);
    choices.append(button);
    if(option.selected)preview(button,preset);
  }
  return group;
}
