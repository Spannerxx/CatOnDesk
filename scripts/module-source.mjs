/** Normalize checkout line endings before embedding ESM inside DSH's module-loader factory. */
export function moduleSource(source){
 return source.replace(/\r\n?/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,'')
}
