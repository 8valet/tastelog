import {execFileSync} from 'node:child_process';
import {SetupError} from './setup-db.mjs';

export function hostPort(env){
  const port=env.TASTELOG_PORT??'3000';
  const site=new URL(env.SITE_URL);
  if(!/^[1-9]\d{3,4}$/.test(port)||Number(port)<1024||Number(port)>65535)
    throw new SetupError('Choose a TASTELOG_PORT from 1024 to 65535.');
  if(site.protocol==='http:'&&(!['localhost','127.0.0.1'].includes(site.hostname)||site.port!==port))
    throw new SetupError('Use the same local port in SITE_URL and TASTELOG_PORT (default 3000).');
  return port;
}

export function localCompose(env,start=false){
  const port=hostPort(env);
  // Avoid implicit overrides from the current shell and never pass the maintenance URI.
  const inherited=Object.fromEntries(Object.entries(process.env).filter(([key])=>
    /^(PATH|PROGRAMFILES|PROGRAMDATA|PROGRAMW6432|SYSTEMROOT|WINDIR|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL|COMSPEC|PATHEXT|DOCKER_CONFIG|XDG_RUNTIME_DIR)$/i.test(key)));
  const docker=(args)=>execFileSync('docker',args,{windowsHide:true,stdio:'pipe',encoding:'utf8',env:inherited}).trim();
  try{
    if(process.env.DOCKER_HOST||process.env.DOCKER_CONTEXT||
       !/^(npipe:|unix:)/.test(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}'])))
      throw new SetupError('Use a local Docker context without DOCKER_HOST or DOCKER_CONTEXT overrides.');
    const args=['compose','--env-file','.env.local','-f','compose.yaml'];
    const config=JSON.parse(docker([...args,'config','--format','json']));
    const service=config.services.tastelog;
    if(!['SITE_URL','LIBRARY_OWNER_ID','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'].every(k=>env[k]===service.environment[k])||
       service.ports.length!==1||service.ports[0].host_ip!=='127.0.0.1'||String(service.ports[0].published)!==port)
      throw new SetupError('Compose disagrees with .env.local. Check interpolation and port settings.');
    docker(['info','--format','{{.ServerVersion}}']);
    if(start){
      console.log('Building the web app and waiting for its health check…');
      docker([...args,'up','--build','--detach','--wait','--wait-timeout','120']);
      console.log('TasteLog is running on 127.0.0.1:'+port+'. Open '+env.SITE_URL+'/admin/library');
    }else console.log('Local Compose configuration passed. Loopback port '+port+'.');
  }catch(error){
    if(error instanceof SetupError)throw error;
    throw new SetupError('Check the local Docker engine, Compose and .env.local. See docs/guided-install.md for diagnostics.');
  }
}
