import {copyFileSync} from 'node:fs'
for(const font of ['dm-sans','space-grotesk']){
 const base='node_modules/@fontsource-variable/'+font+'/'
 copyFileSync(base+'files/'+font+'-latin-wght-normal.woff2','public/'+font+'.woff2')
 copyFileSync(base+'LICENSE','public/'+font+'-license.txt')
}
