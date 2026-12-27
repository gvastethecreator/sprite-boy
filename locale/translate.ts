import type { ReactNode } from "react";
import { labels } from "./labels";
import { templates } from "./templates";

// Keep project names, commands and serialized data in their original form.
// Only the presentation layer resolves a message in the selected language.
export function phrase(key: keyof typeof labels): string {
  return document.documentElement.lang === "es" ? labels[key] : key;
}

function literal(value: string) {
  return Object.hasOwn(labels, value) ? labels[value as keyof typeof labels] : value;
}

function pattern(source: string) {
  const parts = source.split("{}");
  const fixed = parts.reduce((a,b)=>a.length>b.length?a:b);
  const expression = parts.map(part=>part.replace(/[.*+?^$()|[\]\\]/g,"\\$&")).join("(.*?)");
  return {fixed, expression:new RegExp("^"+expression+"$")};
}

const messages = Object.entries(templates)
  .map(([source, translation])=>({...pattern(source),translation}))
  .sort((a,b)=>b.fixed.length-a.fixed.length);
const recent = new Map<string,string>();
function message(value:string){
  if (Object.hasOwn(labels,value)) return literal(value);
  if (!value || value.length>650) return value;
  const cached=recent.get(value);
  if (cached!==undefined) return cached;
  let translated=value;
  for(const {fixed,expression,translation} of messages){
    if (!value.includes(fixed)) continue;
    const match=expression.exec(value);
    if(!match) continue;
    let next=1;
    translated=translation.replace(/\{(\d*)\}/g,(_, index:string)=>{
      const field=match[index===""?next++:Number(index)+1]??"";
      return literal(field);
    });
    break;
  }
  if(recent.size>=512)recent.clear();
  recent.set(value,translated);
  return translated;
}

export function ui(value:string):string;
export function ui(value:string|undefined):string|undefined;
export function ui(value:string|null):string|null;
export function ui(value:string|null|undefined):string|null|undefined;
export function ui(value:ReactNode):ReactNode;
export function ui(value:ReactNode):ReactNode{
  return typeof value==="string"&&document.documentElement.lang==="es" ? message(value) : value;
}
