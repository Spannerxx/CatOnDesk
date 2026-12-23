import {posix,win32} from 'node:path'
/** Native build arguments are tested without invoking a shell. */
export function nativeBuildPlan(platform,root,environment=process.env){
 if(!['darwin','win32'].includes(platform))throw Error('Native input supports macOS and Windows')
 const path=platform==='win32'?win32:posix,bin=path.join(root,'bin')
 if(platform==='darwin')return {bin,output:path.join(bin,'keyboard-monitor'),commands:[{program:'/usr/bin/swiftc',args:['-O','-module-cache-path',path.join(bin,'module-cache'),path.join(root,'keyboard.swift'),'-o',path.join(bin,'keyboard-monitor')]}]}
 const systemRoot=environment.SystemRoot||environment.SYSTEMROOT||'C:\\Windows',output=path.join(bin,'keyboard-monitor.exe')
 return {bin,output,commands:['Framework','Framework64'].map(name=>{
  const directory=path.join(systemRoot,'Microsoft.NET',name,'v4.0.30319')
  return {program:path.join(directory,'csc.exe'),args:['/nologo','/optimize+','/target:exe','/reference:'+path.join(directory,'System.Windows.Forms.dll'),'/out:'+output,path.join(root,'keyboard.cs')]}
 })}
}
