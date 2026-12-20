import schema from './3DSS.v2.1.0.schema.json' with {type:'json'}
import {validateG2,usesG2} from './groups.js'
export {usesG2}
let check
export function errorsForStudy(doc,Ajv){
 try{
 check??=new Ajv({strict:true,strictTypes:true,strictSchema:false,strictRequired:false,validateSchema:false,validateFormats:false,allErrors:true}).compile(schema)
 if(!check(doc))return check.errors
 validateG2(doc)
 return []
 }catch(e){return [{instancePath:'',keyword:'G2',message:e.message}]}
}
