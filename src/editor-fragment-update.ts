import type {DocNode,Fragment} from './editor-structure';

// Only the windowed editor can replace existing nodes through this path.
// Share the immutable base with undo snapshots, never another snapshot's writes.
type Changes={base:Fragment['nodes'];writes:Map<string,DocNode>};
const pending=new WeakMap<Fragment,Changes>();
const maxWrites=128;

export function nodeAt(fragment:Fragment,id:string):DocNode{
  const state=pending.get(fragment);
  if(!state)return fragment.nodes[id];
  return state.writes.get(id)??state.base[id];
}

// A complete read (save, worker clone, export or a generic structural command)
// gets the same enumerable flat dictionary, including unchanged and offscreen IDs.
function materialize(this:Fragment){
  const state=pending.get(this)!;
  if(state.writes.size){
    const nodes={...state.base};
    for(const [id,node] of state.writes)nodes[id]=node;
    state.base=nodes;
    state.writes.clear();
  }
  return state.base;
}

const nodesProperty:PropertyDescriptor={
  enumerable:true,configurable:true,get:materialize,
  set(this:Fragment,nodes:Fragment['nodes']){
    Object.defineProperty(this,'nodes',{value:nodes,enumerable:true,writable:true,configurable:true});
    pending.delete(this);
  }
};

// Reordering roots changes no node. Keep pending cell edits lazy, including
// across undo. A later replaceWindowNode always forks the writes map.
export function copyRootOrder(fragment:Fragment):Fragment{
  const state=pending.get(fragment);
  const rootIds=fragment.rootIds.slice();
  if(!state)return {...fragment,rootIds};
  const descriptors=Object.getOwnPropertyDescriptors(fragment);
  const next:Fragment=Object.create(Object.getPrototypeOf(fragment),{...descriptors,
    rootIds:{...descriptors.rootIds,value:rootIds}});
  pending.set(next,state);
  return next;
}

export function sameNodeStore(a:Fragment,b:Fragment){
  const left=pending.get(a),right=pending.get(b);
  return left||right?left===right:a.nodes===b.nodes;
}

export function replaceWindowNode(fragment:Fragment,node:DocNode):Fragment{
  const previous=pending.get(fragment);
  // Repeated typing in one paragraph occupies a single slot. Bound the cost
  // even for long sessions editing many different cells, without retaining a chain.
  const compact=previous&&previous.writes.size>=maxWrites&&!previous.writes.has(node.id);
  const base=previous&&!compact?previous.base:fragment.nodes;
  if(!Object.hasOwn(base,node.id))throw Error('ไม่พบ Node ที่ต้องการแก้ไข');
  const writes=new Map(previous?.writes);
  writes.set(node.id,node);
  // Preserve fragment field order and extra metadata without invoking the old getter.
  const descriptors=Object.getOwnPropertyDescriptors(fragment);
  const next:Fragment=Object.create(Object.getPrototypeOf(fragment),{...descriptors,nodes:nodesProperty});
  pending.set(next,{base,writes});
  return next;
}
