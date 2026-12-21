export const previewDatePlaceholder='2000-01-01';

// Walk the declared dates for a concrete request, including each Section use and Area entry.
export function visitDateFields(definition, sample, visit){
  if(!definition)return;
  const formats=Object.values(definition.areaFormats??{});
  function fields(schema, values, path){
    if(!values||typeof values!=='object'||Array.isArray(values))return;
    for(const [key,field] of Object.entries(schema?.fields??{})){
      const at=[...path,key],value=Object.hasOwn(values,key)?values[key]:undefined;
      if(field.type==='date')visit(values,key,at);
      else if(field.type==='array'&&Array.isArray(value)){
        value.forEach((item,index)=>fields(field.items,item,[...at,index]));
      }else if(field.type==='area'&&Array.isArray(value)){
        value.forEach((entry,index)=>{
          const format=formats.find(format=>format.ownerAreaId===field.areaId&&format.key===entry?.format);
          if(format)fields(format.inputSchema,entry.data,[...at,index,'data']);
        });
      }
    }
  }
  fields(definition.globalSchema,sample.data,['data']);
  if(Array.isArray(sample.sections))sample.sections.forEach((instance,index)=>{
    const section=definition.sections?.find(section=>section.sectionKey===instance?.sectionKey);
    if(!section)return;
    fields(section.inputSchema,instance.data,['sections',index,'data']);
    for(const band of ['header','footer'])fields(section[band]?.inputSchema,instance[band],['sections',index,band]);
  });
}
