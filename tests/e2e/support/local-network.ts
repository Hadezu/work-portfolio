import type {Page} from '@playwright/test';

const localHosts=new Set(['127.0.0.1','localhost','[::1]']);

export async function isolateLocalNetwork(page:Page){
  const externalRequests:string[]=[];
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(localHosts.has(url.hostname))return route.continue();
    externalRequests.push(url.origin+url.pathname);
    return route.abort('blockedbyclient');
  });
  return externalRequests;
}
