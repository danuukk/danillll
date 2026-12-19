const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=fs.existsSync(path.join(__dirname,'dist/index.html'))?path.join(__dirname,'dist'):__dirname;
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('index.html'), app=read('app.js'),data=JSON.parse(read('assets/data/layers.json'));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g))if(!/^(https?:|#)/.test(m[1]))assert(fs.existsSync(path.join(root,m[1])),m[1]);
const raw={};
for(const [id,count,types] of [['geology',41,['Polygon','MultiPolygon']],['points',17,['Point']],['lines',15,['LineString','MultiLineString']],['polygons',17,['Polygon','MultiPolygon']]]){
 assert(html.includes('data-source="'+id+'"'));
 const d=JSON.parse(read('assets/data/'+id+'.geojson'));raw[id]=d;
 assert.equal(d.type,'FeatureCollection');assert.equal(d.features.length,count);
 for(const f of d.features){assert(types.includes(f.geometry.type));assert(f.properties.source&&f.properties.name);}
}
const palette=JSON.parse(read('assets/data/geology-colors.json')),colors=new Map(palette.map(x=>[x.code,x.fillColor]));
assert.equal(colors.size,15);assert.equal(new Set(colors.values()).size,15);
for(const f of raw.geology.features){assert.equal(f.properties.fillColor,colors.get(f.properties.code));assert.equal(f.properties.fill,f.properties.fillColor);assert(/^#[0-9a-f]{6}$/.test(f.properties.fillColor));}
assert.equal(data.district.name,'Мелеузовский район');assert.equal(data.layers.length,6);assert(!data.layers.some(x=>x.id==='geology'));
for(const layer of data.layers)for(const p of [layer.preview,layer.source,layer.thumb])assert(fs.existsSync(path.join(root,p)),p);
const ui=new Map();
function make(){return {children:[],classList:{toggle(){},add(){},remove(){}},style:{},setAttribute(){},append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},removeAttribute(){},addEventListener(){}}}
const document={getElementById(id){if(!ui.has(id))ui.set(id,make());return ui.get(id)},querySelectorAll(){return []},createElement(){return make()}};
const active=new Set();const pane={style:{}};
const mockMap={hasLayer:l=>active.has(l),removeLayer:l=>active.delete(l),attributionControl:{addAttribution(){}},getPane:()=>pane};
function layer(data,options){return {data,options,addTo(m){active.add(this);return this},on(){},setOpacity(v){this.opacity=v},bringToFront(){}}}
const L={geoJSON:layer,imageOverlay:layer};
const ctx=vm.createContext({document,window:{},console,L,mockMap,raw,data,palette,confirm:()=>true,localStorage:{setItem(){}},setTimeout:()=>0,clearTimeout(){},fetch:async url=>({ok:true,json:async()=>url.endsWith('geology-colors.json')?palette:raw[url.match(/([a-z]+)\.geojson$/)[1]]})});
vm.runInContext(app.replace(/\binit\(\);\s*$/,''),ctx);
vm.runInContext('map=mockMap;items=data.layers.map(x=>({...x,active:false}));',ctx);
(async()=>{
 await vm.runInContext('loadSources()',ctx);
 assert.equal(active.size,3);
 for(const id of Object.keys(raw)){
  vm.runInContext('setSource('+JSON.stringify(id)+',false,false)',ctx);
  assert(!vm.runInContext('map.hasLayer(sourceGroups['+JSON.stringify(id)+'])',ctx));
  vm.runInContext('setSource('+JSON.stringify(id)+',true,false)',ctx);
  assert(vm.runInContext('map.hasLayer(sourceGroups['+JSON.stringify(id)+'])',ctx));
 }
 assert.equal(active.size,4);
 for(const f of raw.geology.features){
  const style=vm.runInContext('sourceStyle(sourceDef("geology"),'+JSON.stringify(f)+')',ctx);
  assert.equal(style.fill,true);assert.equal(style.fillColor,colors.get(f.properties.code));assert.equal(style.fillOpacity,.92);
 }
 vm.runInContext('setSourceOpacity("geology",35)',ctx);assert.equal(vm.runInContext('sourceStyle(sourceDef("geology"),raw.geology.features[0]).fillOpacity',ctx),.35);
 vm.runInContext('rebuildSources()',ctx);assert.equal(active.size,4);
 vm.runInContext("drawFeatures=[{id:'manual'}];vectorLayers.set('manual',{});clearVectors();",ctx);assert.equal(active.size,4);
 vm.runInContext('geologyPalette=new Map()',ctx);
 assert.equal(vm.runInContext('geologyColor(raw.geology.features[0].properties)',ctx),raw.geology.features[0].properties.fillColor);
 console.log('OK: 41 geology polygons, 15 fill classes, six rasters, source toggles, independent vectors, opacity and color fallback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
