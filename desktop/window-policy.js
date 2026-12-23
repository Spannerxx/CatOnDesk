/** The companion is an OS window, independent of the DSH renderer and its bounds. */
export function configureGlobalWindow(window,platform){
 if(platform==='darwin')window.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true})
}
